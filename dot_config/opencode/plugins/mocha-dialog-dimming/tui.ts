import { BoxRenderable, RGBA, type Renderable } from "@opentui/core"
import { Plugin } from "@opencode/plugin/tui"

const DIALOG_LAYER = 3000
const DEFAULT_BACKDROP = RGBA.fromInts(0, 0, 0, 150)
const UNDERLAY_OPACITY = 0.6

export default Plugin.define({
  id: "mocha.dialog-dimming",
  setup(context) {
    // The host dialog backdrop is not a public plugin slot.
    if (context.app.version !== "2.5.1") return

    let backdrop: BoxRenderable | undefined
    const dimmed = new Map<Renderable, { original: number; applied: number }>()

    function restoreOpacity(node: Renderable, original: number, applied: number) {
      if (!node.isDestroyed && node.opacity === applied) node.opacity = original
      dimmed.delete(node)
    }

    const restore = () => {
      if (backdrop && !backdrop.isDestroyed && backdrop.backgroundColor.a === 0) {
        backdrop.backgroundColor = DEFAULT_BACKDROP
      }
      backdrop = undefined
      for (const [node, { original, applied }] of dimmed) restoreOpacity(node, original, applied)
    }

    const updateDialog = async () => {
      const canvas = context.theme.background.base
      if (canvas.a !== 0) {
        restore()
        return
      }

      const root = context.renderer.root
      const children = root.getChildren()
      const nextBackdrop = children
        .filter((node) => node.zIndex === DIALOG_LAYER)
        .flatMap((node) => node.getChildren())
        .find(
          (node): node is BoxRenderable =>
            node instanceof BoxRenderable &&
            node.zIndex === DIALOG_LAYER &&
            (node === backdrop || node.backgroundColor.equals(DEFAULT_BACKDROP)),
        )

      if (nextBackdrop !== backdrop) restore()
      if (!nextBackdrop) return

      // Filling transparent terminal cells with a translucent black box makes them opaque.
      backdrop = nextBackdrop
      if (backdrop.backgroundColor.a !== 0) backdrop.backgroundColor = canvas

      for (const [node, { original, applied }] of dimmed) {
        if (node.parent !== root) restoreOpacity(node, original, applied)
      }

      for (const node of children) {
        if (node.zIndex >= DIALOG_LAYER || node.opacity === dimmed.get(node)?.applied) continue
        const original = node.opacity
        const applied = original * UNDERLAY_OPACITY
        dimmed.set(node, { original, applied })
        node.opacity = applied
      }
    }

    context.renderer.setFrameCallback(updateDialog)
    return () => {
      context.renderer.removeFrameCallback(updateDialog)
      restore()
    }
  },
})
