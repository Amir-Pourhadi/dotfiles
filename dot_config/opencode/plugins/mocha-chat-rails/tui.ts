import {
  BoxRenderable,
  ScrollBoxRenderable,
  TextAttributes,
  TextNodeRenderable,
  TextRenderable,
  type Renderable,
} from "@opentui/core"
import { Plugin } from "@opencode/plugin/tui"

export default Plugin.define({
  id: "mocha.chat-rails",
  setup(context) {
    // The host transcript is not a public plugin slot. Recheck the layout on upgrade.
    if (context.app.version !== "2.5.1") return

    const changed = new Map<BoxRenderable | TextNodeRenderable, () => void>()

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

    const updateTranscript = async () => {
      const route = context.ui.router.current()
      const theme = context.theme
      const visible = new Set<BoxRenderable | TextNodeRenderable>()

      if (
        route.type === "session" &&
        theme.background.base.a === 0 &&
        theme.background.raised.base.a === 0 &&
        theme.border.base.a > 0
      ) {
        const transcript = findTranscript(route.sessionID)
        if (transcript) {
          const badgeBackground = theme.hue.accent[context.themeMode === "light" ? 300 : 200]
          const badgeForeground = theme.hue.neutral[900]
          for (const node of descendants(transcript)) {
            if (node instanceof TextRenderable) {
              const [badge, name, extra] = node.getTextChildren()
              // Attachment labels are bold accent spans followed by a muted name.
              if (
                extra ||
                !(badge instanceof TextNodeRenderable) ||
                !(name instanceof TextNodeRenderable) ||
                !(badge.attributes & TextAttributes.BOLD) ||
                !badge.bg?.equals(badgeBackground) ||
                !name.fg?.equals(theme.text.muted)
              ) {
                continue
              }

              const original = badge.fg
              if (original?.a === 0) {
                badge.fg = badgeForeground
                changed.set(badge, () => {
                  if (!badge.isDestroyed && badge.fg?.equals(badgeForeground)) badge.fg = original
                })
              }
              if (changed.has(badge)) visible.add(badge)
              continue
            }

            if (!(node instanceof BoxRenderable)) continue
            const border = node.border
            if (!Array.isArray(border) || !border.includes("left")) continue
            const color = node.borderColor
            if (color.a === 0) {
              const applied = theme.border.base
              node.borderColor = applied
              changed.set(node, () => {
                if (!node.isDestroyed && node.borderColor.equals(applied)) node.borderColor = color
              })
            }
            if (changed.has(node)) visible.add(node)
          }
        }
      }

      for (const [node, restore] of changed) {
        if (visible.has(node)) continue
        restore()
        changed.delete(node)
      }
    }

    context.renderer.setFrameCallback(updateTranscript)
    return () => {
      context.renderer.removeFrameCallback(updateTranscript)
      for (const restore of changed.values()) restore()
      changed.clear()
    }
  },
})

function* descendants(root: Renderable): Generator<Renderable> {
  for (const child of root.getChildren()) {
    yield child
    yield* descendants(child)
  }
}
