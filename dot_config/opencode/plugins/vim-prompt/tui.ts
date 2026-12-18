import {
  BoxRenderable, EmbeddedTerminalRenderable, RGBA, ScrollBoxRenderable, TextareaRenderable, TextNodeRenderable,
  TextRenderable,
  type EditorTraits, type KeyEvent, type Renderable,
} from "@opentui/core"
import { Plugin } from "@opencode/plugin/tui"
import { createComputed, createRoot } from "solid-js"
import { AdmissionTracker } from "./admissions"
import { restoreDraft, snapshotDraft } from "./draft"
import { editInSplit } from "./editor"
import { formatKey, shortcutSearchText, shortcuts, unavailableShortcut } from "./shortcuts"

// The @opentui/core value imports must stay in this entry file: the host
// resolves them here, but not from sibling plugin modules.

type Prompt = { input: TextareaRenderable; rail: BoxRenderable; container: BoxRenderable }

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

/** Owns composer visibility plus the red rail/label shown for a draft in Normal mode. */
class ComposerView {
  private readonly hidden = new Set<Renderable>()
  private originalRailColor: RGBA | undefined
  private appliedRailColor: RGBA | undefined
  private coloredLabel: { node: TextNodeRenderable; color: RGBA | undefined; applied: RGBA } | undefined

  constructor(private readonly prompt: Prompt) {}

  show() {
    for (const node of this.hidden) {
      if (!node.isDestroyed) node.visible = true
    }
    this.hidden.clear()
  }

  /** Hide the composer box only; the footer row (last child) always stays. */
  hideComposer() {
    // Without taking over the host's visibility on the container, which also
    // hides the composer while Find is open.
    for (const node of this.prompt.container.getChildren().slice(0, -1)) {
      if (!node.visible) continue
      node.visible = false
      this.hidden.add(node)
    }
  }

  hideAll() {
    for (const node of this.prompt.container.getChildren()) {
      if (!node.visible) continue
      node.visible = false
      this.hidden.add(node)
    }
  }

  showNative() {
    this.show()
    this.restoreAppearance()
  }

  dispose() {
    this.showNative()
  }

  showCommand(color: RGBA) {
    this.show()
    const { rail, input } = this.prompt
    if (!rail.isDestroyed && !rail.borderColor.equals(color)) {
      this.originalRailColor = rail.borderColor
      rail.borderColor = color
      this.appliedRailColor = color
    }

    const label = findAgentLabel(input)
    if (!label) return
    if (this.coloredLabel?.node !== label) {
      this.restoreLabel()
      this.coloredLabel = { node: label, color: label.fg, applied: color }
    }
    this.coloredLabel.applied = color
    if (!label.fg?.equals(color)) label.fg = color
  }

  restoreAppearance() {
    this.restoreLabel()
    const { rail } = this.prompt
    if (this.originalRailColor && !rail.isDestroyed && rail.borderColor.equals(this.appliedRailColor)) {
      rail.borderColor = this.originalRailColor
    }
    this.originalRailColor = undefined
    this.appliedRailColor = undefined
  }

  private restoreLabel() {
    const colored = this.coloredLabel
    this.coloredLabel = undefined
    if (!colored || colored.node.isDestroyed) return
    if (colored.node.fg?.equals(colored.applied)) colored.node.fg = colored.color
  }
}

const GUIDE_TITLE = "Shortcuts"
const GUIDE_BINDS = [
  "space", "semicolon", "backslash", "quote", "period", "comma", "equal", "lt", "gt",
  "#", "$", "%", "^", "&", "*", "(", ")", "_", "|", "~",
  "shift+leftbracket", "shift+rightbracket",
].join(",")

export default Plugin.define({
  id: "vim.prompt",
  setup(context) {
    // The composer's renderable tree and traits are internal to the host.
    if (context.app.version !== "2.5.1") return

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
    const admissions = new AdmissionTracker()
    // Plugin storage memory survives hot reloads (but not TUI exit).
    const [editorSize, setEditorSize] = context.storage.memory("editor-size", { initial: { percent: 33 } })

    function currentRoute() {
      const current = route()
      if (current.type === "home") return "home"
      if (current.type === "session") return current.sessionID
    }

    function activePrompt() {
      // Note: focusable is deliberately not checked. Normal mode sets it to
      // false so the host cannot refocus the composer after each keypress.
      if (!prompt || prompt.input.isDestroyed || promptRoute !== currentRoute()) return
      const focused = renderer.currentFocusedRenderable
      // A clicked transcript keeps Normal shortcuts working.
      if (!focused || focused === prompt.input || focused instanceof ScrollBoxRenderable) return prompt
    }

    function setInsert(value: boolean) {
      insert = value
      admissions.clearPending()
      if (promptRoute === "home") homeInsert = value
    }

    function commandColor() {
      return context.theme.hue.red?.[300] ?? RGBA.fromHex("#F38BA8")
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
        view.showCommand(commandColor())
      } else {
        if (active.input.focused) active.input.blur()
        active.input.focusable = false
        view.restoreAppearance()
        view.hideComposer()
      }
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
            onSize: (percent) => setEditorSize((draft) => {
              draft.percent = percent
            }),
          },
        )
        if (result.status === "kept") {
          context.ui.toast.show({
            message: `OpenCode draft changed or closed. Edited copy saved at ${result.path}`,
            variant: "warning",
          })
        }
      } catch (error) {
        context.ui.toast.show({
          title: "Couldn't open the split editor",
          message: error instanceof Error ? error.message : String(error),
          variant: "error",
        })
      } finally {
        editing = false
        if (!disposed && currentRoute() === key && activePrompt()?.input === input) enterInsert()
      }
    }

    const scan = async () => {
      const key = currentRoute()
      if (key !== promptRoute || !prompt || prompt.input.isDestroyed) {
        view?.showNative()
        if (key !== promptRoute) insert = false
        promptRoute = key
        prompt = key ? findPrompt(renderer.root) : undefined
        view = prompt ? new ComposerView(prompt) : undefined
        // A failed first send can return home with its draft restored.
        if (key === "home" && prompt) insert = homeInsert && draftHasContent(prompt.input)
      }
      updateComposer()
    }
    renderer.setFrameCallback(scan)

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
      const admission = admissions.take(data.sessionID, data.inboxID)
      if (!admission) return
      const { input, ready } = admission
      if (!ready || !insert || prompt?.input !== input || input.isDestroyed || input.plainText !== "") return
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
        case "terminal-focus":
          return available("terminal.close", snapshot) && available("pane.focus.right", snapshot)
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
        case "terminal-focus": return context.keymap.dispatch("pane.focus.right")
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
      context.keymap.dispatch(command)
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
          placeholder: "Find a shortcut",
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
    // The host terminal forwards keys ahead of its keymap. Reserve only the
    // two pane-return chords here and leave bare Tab to shell completion.
    function returnFromTerminal(event: KeyEvent) {
      if (!(renderer.currentFocusedRenderable instanceof EmbeddedTerminalRenderable)) return
      const alt = event.meta || event.option
      if (event.ctrl || event.super || event.hyper) return
      if (alt && event.name === "backspace" && !event.shift && available("terminal.close")) {
        event.preventDefault()
        event.stopPropagation()
        context.keymap.dispatch("terminal.close")
        return
      }
      const back = (event.name === "left" && alt && !event.shift) ||
        (!insert && event.name === "tab" && event.shift && !alt)
      if (!back || !available("pane.focus.left")) return
      event.preventDefault()
      event.stopPropagation()
      context.keymap.dispatch("pane.focus.left")
    }
    renderer.keyInput.prependListener("keypress", returnFromTerminal)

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
          bind: GUIDE_BINDS,
          enabled: inNormal,
          run: showGuide,
        },
        {
          id: "vim-prompt.normal",
          title: "Return to Normal mode",
          bind: "escape",
          enabled: () => {
            const input = activePrompt()?.input
            return Boolean(insert && input?.focused && !input.traits.capture?.includes("escape") &&
              input.traits.status !== "SHELL")
          },
          run: () => {
            setInsert(false)
            updateComposer()
          },
        },
      ],
    }))

    return () => {
      disposed = true
      renderer.removeFrameCallback(scan)
      renderer.keyInput.off("keypress", returnFromTerminal)
      unlisten()
      stopWatching()
      view?.dispose()
      const active = activePrompt()
      if (active) {
        active.input.focusable = true
        active.input.focus()
      }
    }
  },
})
