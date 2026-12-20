import { BoxRenderable, LayoutEvents, RGBA, ScrollBoxRenderable, type Renderable } from "@opentui/core"
import { Plugin } from "@opencode/plugin/tui"

const DIALOG_LAYER = 3000
const TOAST_LAYER = 2600
const AUTOCOMPLETE_LAYER = 100
const DEFAULT_BACKDROP = RGBA.fromInts(0, 0, 0, 150)
const TERMINAL_BACKGROUND = RGBA.defaultBackground()
const UNDERLAY_OPACITY = 0.6
const FRAME_DONE = Promise.resolve()

export default Plugin.define({
  id: "mocha.dialog-dimming",
  setup(context) {
    // The host overlay layouts are internal to OpenCode.
    if (context.app.version !== "2.6.6") return

    let backdrop: BoxRenderable | undefined
    let panel: BoxRenderable | undefined
    let restorePanel: (() => void) | undefined
    let autocomplete: BoxRenderable | undefined
    let restoreAutocomplete: (() => void) | undefined
    let toast: BoxRenderable | undefined
    let restoreToast: (() => void) | undefined
    let previousMode: string | undefined
    let previousTransparency: boolean | undefined
    const root = context.renderer.root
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

    const updateOverlays = (layoutChanged = false) => {
      const canvas = context.theme.background.base
      const transparent = canvas.a === 0 && context.theme.background.raised.high.a < 1
      const mode = context.keymap.mode.current()
      // Discover newly mounted overlays on layout or input mode changes.
      // On animation-only frames, keep using the boxes already found.
      const discover = layoutChanged || mode !== previousMode || transparent !== previousTransparency
      previousMode = mode
      previousTransparency = transparent
      const cachedAutocomplete =
        autocomplete && !autocomplete.isDestroyed && autocomplete.visible && autocomplete.zIndex === AUTOCOMPLETE_LAYER
          ? autocomplete
          : undefined
      const nextAutocomplete = transparent && mode === "autocomplete"
        ? (cachedAutocomplete ?? (discover ? findAutocomplete(root) : undefined))
        : undefined
      if (nextAutocomplete !== autocomplete) {
        restoreAutocomplete?.()
        restoreAutocomplete = nextAutocomplete && clearUnderlay(nextAutocomplete)
        autocomplete = nextAutocomplete
      }

      const cachedToast =
        toast && !toast.isDestroyed && toast.visible && toast.zIndex === TOAST_LAYER ? toast : undefined
      const nextToast = transparent ? (cachedToast ?? (discover ? findToast(root) : undefined)) : undefined
      if (nextToast !== toast) {
        restoreToast?.()
        restoreToast = nextToast && clearUnderlay(nextToast)
        toast = nextToast
      }

      if (canvas.a !== 0) {
        restore()
        return
      }

      const cachedBackdrop = backdrop && !backdrop.isDestroyed && backdrop.parent?.parent === root ? backdrop : undefined
      const children = cachedBackdrop || discover ? root.getChildren() : undefined
      const nextBackdrop = cachedBackdrop ?? children?.find((node) => node.zIndex === DIALOG_LAYER)?.getChildren()
        .find(
          (node): node is BoxRenderable =>
            node instanceof BoxRenderable &&
            node.zIndex === DIALOG_LAYER &&
            node.backgroundColor.equals(DEFAULT_BACKDROP),
        )

      if (nextBackdrop !== backdrop) restore()
      if (!nextBackdrop || !children) return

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
          const { backgroundColor, border, borderColor, borderStyle } = box
          const restoreUnderlay = clearUnderlay(box)
          restorePanel = () => {
            if (box.isDestroyed) return
            box.backgroundColor = backgroundColor
            box.border = border
            box.borderStyle = borderStyle
            box.borderColor = borderColor
            restoreUnderlay()
          }
          box.border = true
          box.borderStyle = "rounded"
        }
      }
      if (panel) {
        if (!panel.backgroundColor.equals(canvas)) panel.backgroundColor = canvas
        const border = context.theme.surface("dialog").border.base
        if (!panel.borderColor.equals(border)) panel.borderColor = border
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

    const frame = () => {
      updateOverlays()
      return FRAME_DONE
    }
    const onLayout = () => updateOverlays(true)
    root.on(LayoutEvents.LAYOUT_CHANGED, onLayout)
    context.renderer.setFrameCallback(frame)
    return () => {
      context.renderer.removeFrameCallback(frame)
      root.off(LayoutEvents.LAYOUT_CHANGED, onLayout)
      restoreAutocomplete?.()
      restoreToast?.()
      restore()
    }
  },
})

function findToast(parent: Renderable): BoxRenderable | undefined {
  // The host mounts the toast directly inside its top-level app box.
  for (const app of parent.getChildren()) {
    for (const node of app.getChildren()) {
      if (node instanceof BoxRenderable && node.visible && node.zIndex === TOAST_LAYER) return node
    }
  }
}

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
