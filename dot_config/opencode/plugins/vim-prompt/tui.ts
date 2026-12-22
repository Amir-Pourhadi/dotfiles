import {
  BoxRenderable, ScrollBoxRenderable, TextareaRenderable, TextAttributes, TextNodeRenderable,
  TextRenderable,
  type EditorTraits, type Renderable, type SyntaxStyle,
} from "@opentui/core"
import { Plugin } from "@opencode/plugin/tui"
import type { JSX } from "@opentui/solid"
import { createComputed, createRoot, createSignal } from "solid-js"
import { AdmissionTracker } from "./admissions"
import { ComposerView, type Prompt } from "./composer-view"
import { restoreDraft, snapshotDraft } from "./draft"
import { editInSplit } from "./editor"
import { formatKey, shortcutSearchText, shortcuts, unavailableShortcut } from "./shortcuts"

// The @opentui/core value imports must stay in this entry file: the host
// resolves them here, but not from sibling plugin modules.

function findPrompt(node: Renderable): Prompt | undefined {
  if (node instanceof TextareaRenderable) {
    const traits: EditorTraits & { owner?: string; role?: string } = node.traits
    // The host tags its own composer. Dialogs, find, and other editors don't use this role.
    const rail = node.parent?.parent
    const container = rail?.parent
    if (
      traits.owner === "opencode" && traits.role === "prompt" &&
      rail instanceof BoxRenderable && Array.isArray(rail.border) && rail.border.includes("left") &&
      container instanceof BoxRenderable
    ) {
      return { input: node, rail, container }
    }
  }
  for (const child of node.getChildren()) {
    const prompt = findPrompt(child)
    if (prompt) return prompt
  }
}

function draftHasContent(input: TextareaRenderable) {
  return input.plainText.trim().length > 0 || input.extmarks.getAll().length > 0
}

function findAgentLabel(input: TextareaRenderable) {
  // The metadata row below the composer puts the agent before the model.
  const metadata = input.parent?.getChildren().at(-1)?.getChildren()[0]
  const label = metadata?.getChildren()[0]
  const text = label instanceof TextRenderable ? label.getTextChildren()[0] : undefined
  if (text instanceof TextNodeRenderable) return text
}

const GUIDE_TITLE = "Shortcuts"
const NORMAL_MODE_ICON = "\u{F0633}" // Apple Command glyph in Maple Mono NF
const PASTE_STYLE = "extmark.paste"
const FRAME_DONE = Promise.resolve()

function isTranscript(node: Renderable, prompt: Prompt) {
  if (!(node instanceof ScrollBoxRenderable)) return false
  // The transcript wrapper and composer dock are siblings in the chat column.
  const column = node.parent?.parent
  if (!column || column.getChildren()[0] !== node.parent) return false
  for (let ancestor = prompt.container.parent; ancestor && ancestor.id !== "session-pane"; ancestor = ancestor.parent) {
    if (ancestor === column) return true
  }
  return false
}

export default Plugin.define({
  id: "vim.prompt",
  setup(context) {
    // The composer's renderable tree and traits are internal to the host.
    if (context.app.version !== "2.6.7") {
      context.ui.toast.show({
        message: `Local prompt modes are paused on OpenCode ${context.app.version}; last verified on 2.6.7.`,
        variant: "warning",
      })
      return
    }

    const { renderer } = context
    const route = () => context.ui.router.current()
    let prompt: Prompt | undefined
    let promptRoute: string | undefined
    let insert = false
    let homeInsert = false
    let editing = false
    let disposed = false
    let guideOpen = false
    let view: ComposerView | undefined
    let pasteSyntax: SyntaxStyle | null = null
    let restorePasteStyle: (() => void) | undefined
    const admissions = new AdmissionTracker()
    let transcript: ScrollBoxRenderable | undefined
    const [editorSize, setEditorSize] = context.storage.store("editor-size", { initial: { percent: 33 } })
    const [mode, setMode] = createSignal<"Normal" | "Insert">("Normal")
    context.ui.slot({
      prepend: "prompt.footer",
      render(props) {
        const label = new TextRenderable(renderer, { flexShrink: 0 })
        createComputed(() => {
          const shell = props.mode === "shell"
          label.visible = shell || mode() === "Normal"
          // Leave room for the wide Nerd Font glyph to overhang its cell.
          label.content = shell ? "Shell" : `${NORMAL_MODE_ICON} `
          label.attributes = shell ? 0 : TextAttributes.BOLD
          label.fg = shell ? context.theme.text.base : context.theme.text.action.primary.focused
        })
        // The Solid renderer accepts native renderables as slot children.
        return label as unknown as JSX.Element
      },
    })

    function currentRoute() {
      const current = route()
      if (current.type === "home") return "home"
      if (current.type === "session") return current.sessionID
    }

    function activePrompt() {
      // Note: focusable is deliberately not checked. Normal mode sets it to
      // false so the host cannot refocus the composer after each keypress.
      if (!prompt || prompt.input.isDestroyed || !prompt.container.visible || promptRoute !== currentRoute()) return
      const focused = renderer.currentFocusedRenderable
      // A clicked transcript keeps Normal shortcuts working.
      if (!focused || focused === prompt.input || (promptRoute !== "home" && isTranscript(focused, prompt))) return prompt
    }

    function setInsert(value: boolean) {
      insert = value
      setMode(value ? "Insert" : "Normal")
      admissions.clearPending()
      if (promptRoute === "home") homeInsert = value
    }

    function updatePasteStyle(input: TextareaRenderable) {
      const syntax = input.syntaxStyle
      if (syntax === pasteSyntax) return
      restorePasteStyle?.()
      restorePasteStyle = undefined
      pasteSyntax = syntax
      const original = syntax?.getStyle(PASTE_STYLE)
      if (!syntax || !original) return

      // The named style also covers pasted chips restored from older drafts.
      const dark = context.themeMode === "dark"
      syntax.registerStyle(PASTE_STYLE, {
        ...original,
        fg: dark ? "#f9e2af" : "#503c12",
        bg: dark ? "#2d271a" : "#fff3d6",
      })
      input.requestRender()
      restorePasteStyle = () => {
        try {
          syntax.registerStyle(PASTE_STYLE, original)
        } catch {
          // OpenCode may already have destroyed this style after a theme change.
        }
      }
    }

    function updateComposer() {
      const active = activePrompt()
      if (!active || !view) {
        if (insert) view?.showNative()
        return
      }
      if (insert) {
        view.showNative()
        return
      }
      if (editing) {
        if (active.input.focused) active.input.blur()
        active.input.focusable = false
        view.restoreAppearance()
        view.hideAll()
        return
      }
      if (draftHasContent(active.input)) {
        // Restoring a draft can open autocomplete even though Normal mode is active.
        if (active.input.traits.capture?.includes("escape") && context.keymap.mode.current() === "autocomplete") {
          active.input.focus()
          context.keymap.dispatch("prompt.autocomplete.hide")
        }
        if (active.input.focused) active.input.blur()
        active.input.focusable = false
        view.showCommand(context.theme.text.feedback.error.base, findAgentLabel(active.input))
      } else {
        if (active.input.focused) active.input.blur()
        active.input.focusable = false
        view.restoreAppearance()
        view.hideComposer()
      }
    }

    function findTranscript(active: Prompt): ScrollBoxRenderable | undefined {
      if (transcript && !transcript.isDestroyed && isTranscript(transcript, active)) return transcript
      transcript = undefined
      const walk = (node: Renderable): ScrollBoxRenderable | undefined => {
        if (node instanceof ScrollBoxRenderable) return isTranscript(node, active) ? node : undefined
        for (const child of node.getChildren()) {
          const found = walk(child)
          if (found) return found
        }
      }
      for (let ancestor = active.container.parent; ancestor; ancestor = ancestor.parent) {
        if (ancestor.id === "session-pane") {
          transcript = walk(ancestor)
          return transcript
        }
      }
    }

    // Scroll commands fire on key repeat. Dispatching them by ID makes the
    // host rescan every command's enabled state per keypress, so move the
    // transcript scrollbox directly (the mouse wheel's path) and only fall
    // back to dispatch when no transcript is reachable.
    function scrollTranscript(command: string): boolean {
      const active = activePrompt()
      if (!active) return false
      const box = findTranscript(active)
      if (!box) return false
      switch (command) {
        case "session.line.down": box.scrollTop += 1; return true
        case "session.line.up": box.scrollTop -= 1; return true
        case "session.page.down": box.scrollTop += Math.max(1, Math.floor(box.viewport.height / 2)); return true
        case "session.page.up": box.scrollTop -= Math.max(1, Math.floor(box.viewport.height / 2)); return true
        case "session.first": box.scrollTop = 0; return true
        case "session.last": box.scrollTop = box.scrollHeight; return true
      }
      return false
    }

    function enterInsert(text?: string) {
      const active = activePrompt()
      if (!active) return
      setInsert(true)
      view?.showNative()
      active.input.focusable = true
      active.input.focus()
      if (text) active.input.insertText(text)
    }

    const pane = process.env.TMUX_PANE
    async function openSplitEditor() {
      if (!pane || editing) return
      context.ui.dialog.clear()
      const input = activePrompt()?.input
      if (!input) return

      const key = currentRoute()
      const snapshot = snapshotDraft(input)
      editing = true
      setInsert(false)
      updateComposer()
      let resumeInsert = false
      let submitSaved = false
      try {
        const result = await editInSplit(
          pane,
          context.location?.directory ?? process.cwd(),
          snapshot.expanded,
          (draft) => {
            if (
              disposed || currentRoute() !== key || input.isDestroyed || input.plainText !== snapshot.plainText ||
              snapshotDraft(input).markIds !== snapshot.markIds
            ) return false
            restoreDraft(input, draft, snapshot.mentions)
            return true
          },
          {
            sizePercent: editorSize.percent,
            onSize: async (percent) => {
              if (disposed || editorSize.percent === percent) return
              try {
                await setEditorSize((draft) => { draft.percent = percent })
              } catch {
                if (!disposed) context.ui.toast.show({ message: "Couldn't save the split editor size.", variant: "warning" })
              }
            },
          },
        )
        if (result.status === "kept") {
          context.ui.toast.show({
            message: `OpenCode draft changed or closed. Edited copy saved at ${result.path}`,
            variant: "warning",
          })
        } else {
          resumeInsert = true
          submitSaved = result.saved
        }
      } catch (error) {
        if (!disposed) context.ui.toast.show({
          title: "Split editor failed",
          message: error instanceof Error ? error.message : String(error),
          variant: "error",
        })
      } finally {
        editing = false
        if (resumeInsert && !disposed && currentRoute() === key && activePrompt()?.input === input) {
          enterInsert()
          // Saving in the split editor sends the draft, like pressing Enter.
          if (submitSaved) context.keymap.dispatch("prompt.submit")
        } else if (!disposed) updateComposer()
      }
    }

    const scan = () => {
      const key = currentRoute()
      if (key !== promptRoute || !prompt || prompt.input.isDestroyed) {
        view?.showNative()
        if (key !== promptRoute) insert = false
        promptRoute = key
        transcript = undefined
        prompt = key ? findPrompt(renderer.root) : undefined
        view = prompt ? new ComposerView(prompt) : undefined
        // A failed first send can return home with its draft restored.
        if (key === "home" && prompt) insert = homeInsert && draftHasContent(prompt.input)
        setMode(insert ? "Insert" : "Normal")
      }
      if (prompt) updatePasteStyle(prompt.input)
      updateComposer()
    }
    const frame = () => {
      scan()
      return FRAME_DONE
    }
    renderer.setFrameCallback(frame)

    const stopWatching = createRoot((dispose) => {
      createComputed(() => {
        const current = route()
        const sessionID = current.type === "session" ? current.sessionID : undefined
        const items = sessionID ? context.data.session.pending.list(sessionID) : []
        const active = prompt && promptRoute === sessionID && !prompt.input.isDestroyed ? prompt.input : undefined
        admissions.observe(
          sessionID,
          items,
          Boolean(insert && active && active.plainText === ""),
          active,
        )
      })
      return dispose
    })
    const unlisten = context.data.on("session.inbox.enqueued", ({ data }) => {
      const echoed = context.data.session.pending.list(data.sessionID).find((item) => item.id === data.inboxID)
      const admission = admissions.take(data.sessionID, data.inboxID, echoed)
      if (!admission) return
      const { input } = admission
      if (!insert || prompt?.input !== input || input.isDestroyed || input.plainText !== "") return
      setInsert(false)
      updateComposer()
    })

    const inNormal = () => !insert && activePrompt() !== undefined

    function openTabIDs() {
      return context.ui.tabs.list().map((tab) => tab.sessionID)
    }

    function commandSnapshot() {
      const snapshot = new Map<string, boolean>()
      for (const entry of context.keymap.commands()) {
        if (!entry.id) continue
        const enabled = typeof entry.enabled === "function" ? entry.enabled() : entry.enabled !== false
        snapshot.set(entry.id, (snapshot.get(entry.id) ?? false) || enabled)
      }
      return snapshot
    }

    function available(command: string, snapshot?: ReadonlyMap<string, boolean>) {
      // Single checks scan with early exit; only the guide builds a snapshot.
      if (snapshot) return snapshot.get(command) ?? false
      return context.keymap.commands().some((entry) =>
        entry.id === command && (typeof entry.enabled === "function" ? entry.enabled() : entry.enabled !== false))
    }

    // Not available("session.interrupt"): evaluating command enabled()
    // functions must not scan commands, or the scan recurses into itself.
    function sessionRunning() {
      const key = currentRoute()
      return key !== undefined && key !== "home" && context.data.session.status(key) === "running"
    }

    function canRun(command: string, snapshot?: ReadonlyMap<string, boolean>) {
      switch (command) {
        case "insert":
        case "slash":
        case "reference":
        case "shell":
        case "history-previous":
        case "history-next":
          return true
        case "first-tab":
        case "last-tab":
          return context.ui.tabs.enabled() && openTabIDs().length > 0
        case "variant.list":
          return context.ui.model.variant.list().length > 0
      }
      if (command.startsWith("session.tab.select.")) {
        return available(command, snapshot) && context.ui.tabs.list().length >= Number(command.split(".").at(-1))
      }
      return command === "prompt.paste" || available(command, snapshot)
    }

    // Scroll/tab navigation skips the availability scan: these fire on key repeat.
    const FAST = new Set([
      "session.line.down", "session.line.up", "session.page.down", "session.page.up",
      "session.message.next", "session.message.previous",
      "session.message.user.next", "session.message.user.previous",
      "session.first", "session.last",
      "session.tab.next", "session.tab.previous", "session.tab.next_unread", "session.tab.previous_unread",
    ])

    async function runShortcut(command: string): Promise<void> {
      if (!inNormal()) return
      if (!FAST.has(command) && !command.startsWith("session.tab.select.") && !canRun(command)) {
        context.ui.toast.show({ message: unavailableShortcut(command), variant: "info", duration: 2500 })
        return
      }
      switch (command) {
        case "insert": return enterInsert()
        case "slash": return enterInsert("/")
        case "reference": return enterInsert("@")
        case "shell": {
          // The host binds "!" at offset 0 to enter shell mode without typing it.
          enterInsert()
          const shellInput = activePrompt()?.input
          if (!shellInput) return
          shellInput.gotoBufferHome()
          renderer.keyInput.processParsedKey({
            name: "!", sequence: "!", number: false, raw: "!", eventType: "press", source: "raw",
            ctrl: false, shift: false, meta: false, option: false,
          })
          return
        }
        case "prompt.paste":
          enterInsert()
          return context.keymap.dispatch(command)
        case "history-previous":
          enterInsert()
          return context.keymap.dispatch("prompt.history.previous")
        case "history-next":
          enterInsert()
          return context.keymap.dispatch("prompt.history.next")
        case "prompt.stash.pop": {
          const input = activePrompt()?.input
          if (!input) return
          const draft = input.plainText
          const marks = input.extmarks.getAll().map((mark) => mark.id).join(",")
          if (!draft && !marks) break
          const replace = await context.ui.dialog.confirm({
            title: "Replace current draft?",
            message: "Restoring the latest stash will replace the draft in this prompt.",
            label: { confirm: "Replace" },
          })
          if (!replace || !inNormal() || activePrompt()?.input !== input ||
              input.plainText !== draft || input.extmarks.getAll().map((mark) => mark.id).join(",") !== marks) return
          break
        }
        case "first-tab":
        case "last-tab": {
          const ids = openTabIDs()
          const sessionID = command === "first-tab" ? ids[0] : ids.at(-1)
          if (sessionID) context.ui.tabs.focus(sessionID)
          return
        }
        case "session.cd": {
          const key = currentRoute()
          const directory = await context.ui.dialog.prompt({ title: "Change working directory", placeholder: "Directory" })
          if (directory?.trim() && currentRoute() === key) context.keymap.dispatch(command, directory)
          return
        }
        case "session.compact":
        case "app.exit": {
          const key = currentRoute()
          const options = command === "session.compact"
            ? { title: "Compact session?", message: "Summarize earlier messages to reduce context." }
            : { title: "Quit OpenCode?", message: "Close this OpenCode TUI." }
          if (!await context.ui.dialog.confirm(options) || currentRoute() !== key) return
        }
      }
      if (!scrollTranscript(command)) context.keymap.dispatch(command)
      // The host refocuses the composer inside some commands (scroll calls
      // dialog.clear()); blur synchronously so the cursor never flashes.
      const active = activePrompt()
      if (!insert && active) {
        if (active.input.focused) active.input.blur()
        active.input.focusable = false
      }
    }

    async function showGuide(): Promise<void> {
      if (guideOpen) return
      const snapshot = commandSnapshot()
      const options = shortcuts.filter(({ command }) => canRun(command, snapshot)).map((shortcut) => ({
        title: shortcut.title,
        category: shortcut.category,
        footer: shortcut.bind.split(",").map(formatKey).join(" / "),
        searchText: shortcutSearchText(shortcut.bind),
        value: shortcut.command,
      }))
      guideOpen = true
      let command: string | undefined
      try {
        const selection = context.ui.dialog.select({
          title: GUIDE_TITLE,
          placeholder: "Search actions or keys (/ or i; e.g. /gg)",
          options,
        })
        context.ui.dialog.set({ centered: true })
        command = await selection
      } finally {
        guideOpen = false
      }
      if (command !== undefined) await runShortcut(command)
    }

    if (pane) {
      context.keymap.layer(() => ({
        mode: "global",
        priority: 100000,
        commands: [{
          id: "prompt.editor",
          title: "Edit draft in bottom pane",
          group: "Prompt",
          bind: false,
          slash: { name: "editor" },
          palette: true,
          enabled: () => Boolean(currentRoute() && prompt && !prompt.input.isDestroyed),
          run: openSplitEditor,
        }],
      }))
    }
    context.keymap.layer(() => ({
      mode: "global",
      priority: 100000,
      commands: [{
        id: "vim-prompt.close-guide",
        title: "Close Shortcuts",
        bind: "space",
        enabled: () => guideOpen && !renderer.currentFocusedEditor,
        run: () => context.ui.dialog.clear(),
      }],
    }))

    context.keymap.layer(() => ({
      mode: "global",
      priority: 100000,
      commands: [{
        id: "vim-prompt.return-to-session",
        title: "Focus session pane",
        bind: "tab,shift+tab",
        enabled: () => !insert && currentRoute() !== undefined && !activePrompt(),
        run: () => {
          let panel = renderer.currentFocusedRenderable
          while (panel && panel.id !== "session-panel") panel = panel.parent
          if (!panel || !available("pane.focus.left")) return false
          context.keymap.dispatch("pane.focus.left")
        },
      }],
    }))
    context.keymap.layer(() => ({
      priority: 100000,
      commands: [
        ...shortcuts.map(({ bind, title, command }) => ({
          id: `vim-prompt.${command}`,
          bind,
          title,
          group: "Normal Mode",
          enabled: inNormal,
          run: () => runShortcut(command),
        })),
        {
          id: "vim-prompt.guide",
          title: "Show Normal-mode shortcuts",
          bind: "space",
          enabled: inNormal,
          run: showGuide,
        },
        {
          id: "vim-prompt.normal",
          title: "Return to Normal mode",
          bind: "escape",
          enabled: () => {
            const input = activePrompt()?.input
            if (!input || input.traits.capture?.includes("escape") || input.traits.status === "SHELL") return false
            return insert ? input.focused : sessionRunning()
          },
          run: () => {
            if (!insert && sessionRunning()) {
              const input = activePrompt()?.input
              if (!input) return
              // The host needs a focused prompt and handles confirmation itself.
              const previousFocus = renderer.currentFocusedRenderable
              input.focusable = true
              input.focus()
              try {
                context.keymap.dispatch("session.interrupt")
              } finally {
                if (!input.isDestroyed) {
                  if (input.focused) input.blur()
                  input.focusable = false
                }
                if (previousFocus && previousFocus !== input && !previousFocus.isDestroyed) previousFocus.focus()
              }
              return
            }
            setInsert(false)
            updateComposer()
          },
        },
      ],
    }))

    return () => {
      disposed = true
      renderer.removeFrameCallback(frame)
      unlisten()
      stopWatching()
      restorePasteStyle?.()
      view?.showNative()
      const active = activePrompt()
      if (active) {
        active.input.focusable = true
        active.input.focus()
      }
    }
  },
})
