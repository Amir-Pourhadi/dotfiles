import { InputRenderable, ScrollBoxRenderable, type Renderable } from "@opentui/core"
import { Plugin } from "@opencode/plugin/tui"

const DIALOG_LAYER = 3000
const FRAME_DONE = Promise.resolve()

export default Plugin.define({
  id: "vim.dialog",
  setup(context) {
    // The host dialog layer (zIndex 3000) is internal to OpenCode.
    if (context.app.version !== "2.6.3") return

    let backdrop: Renderable | undefined
    let panel: Renderable | undefined
    let list: ScrollBoxRenderable | undefined
    let input: InputRenderable | undefined
    let normal = false

    const scan = () => {
      const root = context.renderer.root
      const next = backdrop && !backdrop.isDestroyed && backdrop.parent?.parent === root
        ? backdrop
        : root.getChildren().find((node) => node.zIndex === DIALOG_LAYER)?.getChildren()
          .find((node) => node.zIndex === DIALOG_LAYER)
      const nextPanel = next?.getChildren()[0]
      if (next !== backdrop || nextPanel !== panel || input?.isDestroyed) {
        backdrop = next
        panel = nextPanel
        input = undefined
        list = undefined
        normal = false
      }
      if (!panel) return
      if (input?.focused) normal = false
      if (list && !list.isDestroyed) return
      if (!context.keymap.commands().some((command) =>
        command.id === "dialog.select.next" &&
        (typeof command.enabled === "function" ? command.enabled() : command.enabled !== false)
      )) return

      // The list can mount later, or disappear while a search has no matches.
      // Keep the search input active during an empty result.
      let foundInput: InputRenderable | undefined
      let foundList: ScrollBoxRenderable | undefined
      const walk = (node: Renderable) => {
        if (node instanceof ScrollBoxRenderable) {
          foundList ??= node
          return
        }
        if (node instanceof InputRenderable && node.traits.status === "FILTER") foundInput = node
        for (const child of node.getChildren()) walk(child)
      }
      walk(panel)
      if (!foundList) return

      list = foundList
      if (input && input === foundInput) return
      input = foundInput
      normal = true
      input?.blur()
    }

    const frame = () => {
      scan()
      return FRAME_DONE
    }
    context.renderer.setFrameCallback(frame)

    const move = (id: string) => () => context.keymap.dispatch(id)
    const hasInput = () => input !== undefined && !input.isDestroyed
    const active = () => panel !== undefined && !panel.isDestroyed &&
      ((list !== undefined && !list.isDestroyed) || hasInput())
    const inNormal = () => normal && active() && !input?.focused
    const inInsert = () => active() && hasInput() && (!normal || input?.focused === true)
    const enterInsert = () => {
      normal = false
      input?.focus()
    }

    context.keymap.layer(() => ({
      mode: "modal",
      priority: 100000,
      commands: [
        { id: "vim-dialog.next", title: "Dialog: next (vim)", bind: "j", enabled: inNormal, run: move("dialog.select.next") },
        { id: "vim-dialog.prev", title: "Dialog: previous (vim)", bind: "k", enabled: inNormal, run: move("dialog.select.prev") },
        { id: "vim-dialog.page-down", title: "Dialog: page down (vim)", bind: "l", enabled: inNormal, run: move("dialog.select.page_down") },
        { id: "vim-dialog.page-up", title: "Dialog: page up (vim)", bind: "h", enabled: inNormal, run: move("dialog.select.page_up") },
        { id: "vim-dialog.home", title: "Dialog: first (vim)", bind: "gg", enabled: inNormal, run: move("dialog.select.home") },
        { id: "vim-dialog.end", title: "Dialog: last (vim)", bind: "shift+g", enabled: inNormal, run: move("dialog.select.end") },
        {
          id: "vim-dialog.search",
          title: "Dialog: search (vim)",
          bind: "/",
          enabled: () => inNormal() && hasInput(),
          run: enterInsert,
        },
        {
          id: "vim-dialog.insert",
          title: "Dialog: insert mode (vim)",
          bind: "i",
          enabled: () => inNormal() && hasInput(),
          run: enterInsert,
        },
        {
          id: "vim-dialog.normal",
          title: "Dialog: normal mode (vim)",
          bind: "escape",
          enabled: inInsert,
          run: () => {
            normal = true
            input?.blur()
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
        "vim-dialog.home",
        "vim-dialog.end",
        "vim-dialog.search",
        "vim-dialog.insert",
        "vim-dialog.normal",
        "vim-dialog.close",
      ],
    }))

    return () => {
      context.renderer.removeFrameCallback(frame)
    }
  },
})
