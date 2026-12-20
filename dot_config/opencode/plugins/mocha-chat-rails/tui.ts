import {
  BoxRenderable,
  LayoutEvents,
  ScrollBoxRenderable,
  TextAttributes,
  TextNodeRenderable,
  TextRenderable,
  type Renderable,
} from "@opentui/core"
import { Plugin } from "@opencode/plugin/tui"

const FRAME_DONE = Promise.resolve()
// Full transcript rescans are coalesced to this interval during scroll and
// animation storms; session events still scan immediately.
const SCAN_INTERVAL_MS = 250

export default Plugin.define({
  id: "mocha.chat-rails",
  setup(context) {
    // The host transcript is not a public plugin slot. Recheck the layout on upgrade.
    if (context.app.version !== "2.6.6") return

    const changed = new Map<BoxRenderable | TextNodeRenderable, () => void>()
    const visible = new Set<BoxRenderable | TextNodeRenderable>()
    const root = context.renderer.root
    let sessionID: string | undefined
    let pane: Renderable | undefined
    let transcript: ScrollBoxRenderable | undefined
    let theme: typeof context.theme | undefined
    let dirty = true
    let urgent = false
    let lastScan = 0

    function findTranscript(root: Renderable, sessionID: string): ScrollBoxRenderable | undefined {
      for (const node of root.getChildren()) {
        if (!(node instanceof ScrollBoxRenderable)) {
          const found = findTranscript(node, sessionID)
          if (found) return found
          continue
        }
        // Only the chat scroll box has rows keyed by message and part IDs.
        const hasMessageRows = node.content.getChildren().some(
          (row) =>
            row.id.startsWith("session-part:") ||
            context.data.session.message.get(sessionID, row.id) !== undefined,
        )
        if (hasMessageRows) return node
      }
    }

    const updateTranscript = () => {
      const route = context.ui.router.current()
      const currentTheme = context.theme
      const nextSession =
        route.type === "session" &&
        currentTheme.background.base.a === 0 &&
        currentTheme.background.raised.base.a === 0 &&
        currentTheme.border.base.a > 0
          ? route.sessionID
          : undefined
      if (sessionID !== nextSession || pane?.isDestroyed) {
        sessionID = nextSession
        pane = undefined
        transcript = undefined
        dirty = true
        urgent = true
      }
      if (sessionID) {
        pane ??= findPane(root)
        if (pane && (!transcript || transcript.isDestroyed)) {
          transcript = findTranscript(pane, sessionID)
          dirty = true
          urgent = true
        }
      }
      if (!dirty && theme === currentTheme) return
      if (theme && theme !== currentTheme) {
        for (const restore of changed.values()) restore()
        changed.clear()
      }
      theme = currentTheme
      urgent = false
      lastScan = performance.now()
      dirty = false
      visible.clear()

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
                if (badge.parent && badge.fg?.equals(badgeForeground)) badge.fg = original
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

      for (const [node, restore] of changed) {
        if (visible.has(node)) continue
        restore()
        changed.delete(node)
      }
    }

    const frame = () => {
      if (urgent || (dirty && performance.now() - lastScan >= SCAN_INTERVAL_MS)) updateTranscript()
      return FRAME_DONE
    }
    // Layout changes catch locally expanded or newly mounted rows; durable
    // events also catch updates that leave a row's geometry unchanged. The
    // frame callback coalesces layout storms instead of rescanning per frame.
    const onLayout = () => {
      dirty = true
    }
    const unlisten = context.data.listen(({ details }) => {
      if ("sessionID" in details.data && details.data.sessionID === sessionID) {
        dirty = true
        urgent = true
      }
    })
    root.on(LayoutEvents.LAYOUT_CHANGED, onLayout)
    context.renderer.setFrameCallback(frame)
    return () => {
      context.renderer.removeFrameCallback(frame)
      root.off(LayoutEvents.LAYOUT_CHANGED, onLayout)
      unlisten()
      for (const restore of changed.values()) restore()
      changed.clear()
    }
  },
})

function findPane(root: Renderable): Renderable | undefined {
  for (const child of root.getChildren()) {
    if (child.id === "session-pane") return child
    if (!(child instanceof BoxRenderable) || child instanceof ScrollBoxRenderable) continue
    const found = findPane(child)
    if (found) return found
  }
}

function* descendants(root: Renderable): Generator<Renderable> {
  for (const child of root.getChildren()) {
    yield child
    yield* descendants(child)
  }
}
