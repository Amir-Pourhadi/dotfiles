import { BoxRenderable, RGBA, ScrollBoxRenderable, type Renderable } from "@opentui/core"
import { Plugin } from "@opencode/plugin/tui"

const DIALOG_LAYER = 3000
const AUTOCOMPLETE_LAYER = 100
const DEFAULT_BACKDROP = RGBA.fromInts(0, 0, 0, 150)
const TERMINAL_BACKGROUND = RGBA.defaultBackground()
const UNDERLAY_OPACITY = 0.6

export default Plugin.define({
  id: "mocha.dialog-dimming",
  setup(context) {
    // The host dialog and autocomplete layouts are internal to OpenCode.
    if (context.app.version !== "2.5.1") return

    let backdrop: BoxRenderable | undefined
    let panel: BoxRenderable | undefined
    let restorePanel: (() => void) | undefined
    let autocomplete: BoxRenderable | undefined
    let restoreAutocomplete: (() => void) | undefined
    const dimmed = new Map<Renderable, { original: number; applied: number }>()

    function restoreOpacity(node: Renderable, original: number, applied: number) {
      if (!node.isDestroyed && node.opacity === applied) node.opacity = original
      dimmed.delete(node)
    }

    const restore = () => {
      restorePanel?.()
      restorePanel = undefined
      panel = undefined
      if (backdrop && !backdrop.isDestroyed && backdrop.backgroundColor.a === 0) {
        backdrop.backgroundColor = DEFAULT_BACKDROP
      }
      backdrop = undefined
      for (const [node, { original, applied }] of dimmed) restoreOpacity(node, original, applied)
    }

    const updateOverlays = async () => {
      const canvas = context.theme.background.base
      const root = context.renderer.root
      const nextAutocomplete =
        canvas.a === 0 && context.theme.background.raised.high.a < 1 ? findAutocomplete(root) : undefined
      if (nextAutocomplete !== autocomplete) {
        restoreAutocomplete?.()
        restoreAutocomplete = nextAutocomplete && clearUnderlay(nextAutocomplete)
        autocomplete = nextAutocomplete
      }

      if (canvas.a !== 0) {
        restore()
        return
      }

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

      const child = backdrop.getChildren()[0]
      const nextPanel = child instanceof BoxRenderable ? child : undefined
      if (nextPanel !== panel) {
        restorePanel?.()
        restorePanel = undefined
        panel = nextPanel
        if (panel) {
          const box = panel
          const { backgroundColor, border, borderColor } = box
          const restoreUnderlay = clearUnderlay(box)
          restorePanel = () => {
            if (box.isDestroyed) return
            box.backgroundColor = backgroundColor
            box.border = border
            box.borderColor = borderColor
            restoreUnderlay()
          }
          box.border = true
        }
      }
      if (panel) {
        panel.backgroundColor = canvas
        panel.borderColor = context.theme.border.base
      }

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

    context.renderer.setFrameCallback(updateOverlays)
    return () => {
      context.renderer.removeFrameCallback(updateOverlays)
      restoreAutocomplete?.()
      restore()
    }
  },
})

function findAutocomplete(parent: Renderable): BoxRenderable | undefined {
  for (const child of parent.getChildren()) {
    if (!(child instanceof BoxRenderable) || child instanceof ScrollBoxRenderable || !child.visible) continue
    if (child.zIndex > AUTOCOMPLETE_LAYER) continue
    if (child.zIndex === AUTOCOMPLETE_LAYER && child.getChildren().some((node) => node instanceof ScrollBoxRenderable)) {
      return child
    }

    const match = findAutocomplete(child)
    if (match) return match
  }
}

function clearUnderlay(box: BoxRenderable) {
  const original = box.renderBefore
  const paint: NonNullable<BoxRenderable["renderBefore"]> = function (buffer, deltaTime) {
    // The default terminal background clears the covered text without an opaque RGB fill.
    buffer.fillRect(this.screenX, this.screenY, this.width, this.height, TERMINAL_BACKGROUND)
    original?.call(this, buffer, deltaTime)
  }
  box.renderBefore = paint
  return () => {
    if (!box.isDestroyed && box.renderBefore === paint) box.renderBefore = original
  }
}
