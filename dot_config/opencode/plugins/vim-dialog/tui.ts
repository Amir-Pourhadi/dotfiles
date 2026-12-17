import { InputRenderable, ScrollBoxRenderable, TextareaRenderable, type Renderable } from "@opentui/core"
import { Plugin } from "@opencode/plugin/tui"

const DIALOG_LAYER = 3000

export default Plugin.define({
  id: "vim.dialog",
  setup(context) {
    // The host dialog layer (zIndex 3000) is internal to OpenCode.
    if (context.app.version !== "2.5.1") return

    let backdrop: Renderable | undefined
    let input: InputRenderable | TextareaRenderable | undefined
    let normal = false

    const focusable = (node: InputRenderable | TextareaRenderable) =>
      node as InputRenderable & { focus?: () => void; blur?: () => void }

    const scan = async () => {
      const root = context.renderer.root
      const next = root
        .getChildren()
        .filter((node) => node.zIndex === DIALOG_LAYER)
        .flatMap((node) => node.getChildren())
        .find((node) => node.zIndex === DIALOG_LAYER)
      if (next === backdrop) return
      backdrop = next
      input = undefined
      normal = false
      if (!next) return

      // Only select-style dialogs (search input + scrollable list) get a
      // normal mode; plain prompts and confirmations keep typing as-is.
      let foundInput: InputRenderable | TextareaRenderable | undefined
      let foundScroll = false
      const walk = (node: Renderable) => {
        if (!foundInput && (node instanceof InputRenderable || node instanceof TextareaRenderable)) {
          foundInput = node
        }
        if (node instanceof ScrollBoxRenderable) foundScroll = true
        for (const child of node.getChildren()) walk(child)
      }
      walk(next)
      if (!foundInput || !foundScroll) return

      input = foundInput
      normal = true
      focusable(foundInput).blur?.()
    }

    context.renderer.setFrameCallback(scan)

    const move = (id: string) => () => context.keymap.dispatch(id)
    // The host page step is 10 items; half a page is 5.
    const step = (id: string, times: number) => () => {
      for (let index = 0; index < times; index++) context.keymap.dispatch(id)
    }
    const active = () => input !== undefined && !input.isDestroyed && backdrop !== undefined && !backdrop.isDestroyed
    const inNormal = () => normal && active()
    const inInsert = () => !normal && active()
    const enterInsert = () => {
      normal = false
      if (input) focusable(input).focus?.()
    }

    context.keymap.layer(() => ({
      mode: "global",
      priority: 100000,
      commands: [
        { id: "vim-dialog.next", title: "Dialog: next (vim)", bind: "j", enabled: inNormal, run: move("dialog.select.next") },
        { id: "vim-dialog.prev", title: "Dialog: previous (vim)", bind: "k", enabled: inNormal, run: move("dialog.select.prev") },
        { id: "vim-dialog.page-down", title: "Dialog: page down (vim)", bind: "l", enabled: inNormal, run: move("dialog.select.page_down") },
        { id: "vim-dialog.page-up", title: "Dialog: page up (vim)", bind: "h", enabled: inNormal, run: move("dialog.select.page_up") },
        { id: "vim-dialog.half-down", title: "Dialog: half page down (vim)", bind: "ctrl+d", enabled: inNormal, run: step("dialog.select.next", 5) },
        { id: "vim-dialog.half-up", title: "Dialog: half page up (vim)", bind: "ctrl+u", enabled: inNormal, run: step("dialog.select.prev", 5) },
        { id: "vim-dialog.home", title: "Dialog: first (vim)", bind: "gg", enabled: inNormal, run: move("dialog.select.home") },
        { id: "vim-dialog.end", title: "Dialog: last (vim)", bind: "shift+g", enabled: inNormal, run: move("dialog.select.end") },
        {
          id: "vim-dialog.search",
          title: "Dialog: search (vim)",
          bind: "/",
          enabled: inNormal,
          run: enterInsert,
        },
        {
          id: "vim-dialog.insert",
          title: "Dialog: insert mode (vim)",
          bind: "i",
          enabled: inNormal,
          run: enterInsert,
        },
        {
          id: "vim-dialog.normal",
          title: "Dialog: normal mode (vim)",
          bind: "escape",
          enabled: inInsert,
          run: () => {
            normal = true
            if (input) focusable(input).blur?.()
          },
        },
        {
          id: "vim-dialog.close",
          title: "Dialog: close (vim)",
          bind: "q",
          enabled: inNormal,
          run: () => context.ui.dialog.clear(),
        },
      ],
      bindings: [
        "vim-dialog.next",
        "vim-dialog.prev",
        "vim-dialog.page-down",
        "vim-dialog.page-up",
        "vim-dialog.half-down",
        "vim-dialog.half-up",
        "vim-dialog.home",
        "vim-dialog.end",
        "vim-dialog.search",
        "vim-dialog.insert",
        "vim-dialog.normal",
        "vim-dialog.close",
      ],
    }))

    return () => {
      context.renderer.removeFrameCallback(scan)
    }
  },
})
