import { BoxRenderable, ScrollBoxRenderable, type Renderable, type RGBA } from "@opentui/core"
import { Plugin } from "@opencode/plugin/tui"

export default Plugin.define({
  id: "mocha.chat-rails",
  setup(context) {
    // The host transcript is not a public plugin slot. Recheck the layout on upgrade.
    if (context.app.version !== "2.5.1") return

    const changed = new Map<BoxRenderable, { original: RGBA; applied: RGBA }>()

    function restore(node: BoxRenderable, { original, applied }: { original: RGBA; applied: RGBA }) {
      if (!node.isDestroyed && sameColor(node.borderColor, applied)) {
        node.borderColor = original
      }
      changed.delete(node)
    }

    function findTranscript(sessionID: string) {
      for (const node of descendants(context.renderer.root)) {
        if (!(node instanceof ScrollBoxRenderable)) continue
        // Only the chat scroll box has rows keyed by message and part IDs.
        const hasMessageRows = node.content.getChildren().some(
          (row) =>
            row.id.startsWith("session-part:") ||
            context.data.session.message.get(sessionID, row.id) !== undefined,
        )
        if (hasMessageRows) return node.content
      }
    }

    const updateRails = async () => {
      const route = context.ui.router.current()
      const theme = context.theme
      const visible = new Set<BoxRenderable>()

      if (
        route.type === "session" &&
        theme.background.base.a === 0 &&
        theme.background.raised.base.a === 0 &&
        theme.border.base.a > 0
      ) {
        const transcript = findTranscript(route.sessionID)
        if (transcript) {
          for (const node of descendants(transcript)) {
            if (!(node instanceof BoxRenderable)) continue
            const border = node.border
            if (!Array.isArray(border) || !border.includes("left")) continue
            const color = node.borderColor
            if (color.a === 0) {
              const applied = theme.border.base
              changed.set(node, { original: color, applied })
              node.borderColor = applied
            }
            if (changed.has(node)) visible.add(node)
          }
        }
      }

      for (const [node, colors] of changed) {
        if (!visible.has(node)) restore(node, colors)
      }
    }

    context.renderer.setFrameCallback(updateRails)
    return () => {
      context.renderer.removeFrameCallback(updateRails)
      for (const [node, colors] of changed) restore(node, colors)
    }
  },
})

function* descendants(root: Renderable): Generator<Renderable> {
  for (const child of root.getChildren()) {
    yield child
    yield* descendants(child)
  }
}

function sameColor(a: RGBA, b: RGBA) {
  return a.r === b.r && a.g === b.g && a.b === b.b && a.a === b.a
}
