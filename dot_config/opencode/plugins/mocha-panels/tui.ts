import { BoxRenderable, ScrollBoxRenderable, type OptimizedBuffer, type RGBA } from "@opentui/core"
import { Plugin } from "@opencode/plugin/tui"

const FRAME_DONE = Promise.resolve()

export default Plugin.define({
  id: "mocha.panels",
  setup(context) {
    // The dividers use the host's internal pane layout.
    if (context.app.version !== "2.6.3") return

    context.ui.slot({
      append: "session.panel",
      render(panel) {
        if (panel.name !== "diff") return null
        context.keymap.layer(() => ({
          priority: 10,
          commands: [
            {
              id: "diff.toggle_fullscreen",
              title: "Toggle diff viewer full screen",
              group: "VCS",
              enabled: () => panel.focused || panel.presentation === "fullscreen",
              // Keep the configured opening mode when changing the current panel.
              run: panel.toggleFullscreen,
            },
          ],
        }))
        return null
      },
    })

    let app: BoxRenderable | undefined
    let restorePaint: (() => void) | undefined

    const update = () => {
      const root = context.renderer.root
      const next = root.getChildren().find(
        (node): node is BoxRenderable =>
          node instanceof BoxRenderable &&
          node.zIndex === 0 &&
          node.width === root.width &&
          node.height === root.height,
      )
      if (next === app) return
      restorePaint?.()
      restorePaint = undefined
      app = next
      if (!next) return

      const original = next.renderAfter
      const paint: NonNullable<BoxRenderable["renderAfter"]> = function (buffer, deltaTime) {
        original?.call(this, buffer, deltaTime)
        const { background, border } = context.theme
        if (background.base.a !== 0 || background.raised.base.a !== 0 || border.base.a === 0) return

        const tabs = this.getChildren()[0]?.getChildren()[0]
        if (tabs instanceof BoxRenderable && needsDivider(tabs)) {
          drawDivider(buffer, tabs, border.base, background.base)
        }

        for (const pane of paneEdges(next)) {
          drawDivider(buffer, pane, border.base, background.base)
        }
      }
      next.renderAfter = paint
      restorePaint = () => {
        if (!next.isDestroyed && next.renderAfter === paint) next.renderAfter = original
      }
    }

    const frame = () => {
      update()
      return FRAME_DONE
    }
    context.renderer.setFrameCallback(frame)
    return () => {
      context.renderer.removeFrameCallback(frame)
      restorePaint?.()
    }
  },
})

function needsDivider(left: BoxRenderable) {
  // The resize handle overlaps the seam and the narrow sidebar overlays the session.
  const right = left.parent?.getChildren().find(
    (node): node is BoxRenderable =>
      node instanceof BoxRenderable &&
      node !== left &&
      node.visible &&
      node.zIndex === 0 &&
      node.width > 0 &&
      node.screenX === left.screenX + left.width &&
      node.screenY === left.screenY &&
      node.height === left.height,
  )
  return right && !hasBorder(left, "right") && !hasBorder(right, "left")
}

function hasBorder(box: BoxRenderable, side: "left" | "right") {
  const { border, borderColor } = box
  return borderColor.a > 0 && (border === true || (Array.isArray(border) && border.includes(side)))
}

function* paneEdges(parent: BoxRenderable): Generator<BoxRenderable> {
  for (const node of parent.getChildren()) {
    if (!(node instanceof BoxRenderable) || node instanceof ScrollBoxRenderable || !node.visible) continue
    if (node.id === "session-pane") {
      if (needsDivider(node)) yield node
      continue
    }
    if (node.id === "diff-tree-top-edge") {
      if (!hasBorder(parent, "right")) yield parent
      return
    }
    yield* paneEdges(node)
  }
}

function drawDivider(buffer: OptimizedBuffer, pane: BoxRenderable, color: RGBA, canvas: RGBA) {
  if (pane.width < 1) return
  const x = pane.screenX + pane.width - 1
  for (let y = pane.screenY; y < pane.screenY + pane.height; y++) {
    buffer.setCellWithAlphaBlending(x, y, "│", color, canvas)
  }
}
