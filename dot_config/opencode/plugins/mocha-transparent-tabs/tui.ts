import {
  BoxRenderable,
  RGBA,
  ScrollBoxRenderable,
  TextAttributes,
  TextNodeRenderable,
  TextRenderable,
  type Renderable,
} from "@opentui/core"
import { Plugin } from "@opencode/plugin/tui"

type TabText = TextRenderable | TextNodeRenderable
// The 2.6.7 pulse renderable exposes a setter-only backgroundColor, so it can
// be cleared here but never read back.
type TabPulse = Renderable & { backgroundColor: RGBA }
const FRAME_DONE = Promise.resolve()

export default Plugin.define({
  id: "mocha.transparent-tabs",
  setup(context) {
    // The host tab strip is not a public plugin slot. Recheck the layout on upgrade.
    if (context.app.version !== "2.6.7") return

    const changed = new Map<BoxRenderable, { original: RGBA; pulse: TabPulse }>()
    const titleColors = new Map<TabText, { original: RGBA; applied: RGBA; target: RGBA }>()
    const activeText = new Set<TabText>()
    let strip: Renderable | undefined
    let lastStripSearch = 0
    let textColor: RGBA | undefined

    function restoreTitleColors(active?: ReadonlySet<TabText>) {
      for (const [part, { original, applied }] of titleColors) {
        if (active?.has(part)) continue
        const attached = part instanceof TextRenderable ? !part.isDestroyed : part.parent !== null
        if (attached && part.fg?.equals(applied)) part.fg = original
        titleColors.delete(part)
      }
    }

    const restore = () => {
      restoreTitleColors()
      for (const [tab, { original, pulse }] of changed) {
        if (!tab.isDestroyed && tab.backgroundColor.a === 0) tab.backgroundColor = original
        // The host drives the pulse background reactively from the same color
        // as the tab, so this only needs to undo the clear until its next update.
        if (!pulse.isDestroyed) pulse.backgroundColor = original
      }
      changed.clear()
    }

    const updateTabs = () => {
      const { base, raised } = context.theme.background
      if (base.a !== 0 || raised.base.a !== 0) {
        restore()
        return
      }

      for (const tab of changed.keys()) {
        if (tab.isDestroyed) changed.delete(tab)
      }

      activeText.clear()
      const text = context.theme.text.base
      if (!textColor?.equals(text)) {
        restoreTitleColors()
        textColor = text
      }
      const accent = context.theme.hue.accent[400]
      const muted = context.theme.text.muted
      if (strip?.isDestroyed || !strip?.parent) strip = undefined
      // With no horizontal strip there is nothing to tint, and re-walking
      // the tree every frame to rediscover that costs scroll frames. Tabs
      // mount rarely, so throttle the re-search; a found strip is walked
      // every frame as before.
      const searchDue = strip !== undefined || performance.now() - lastStripSearch >= 250
      if (searchDue && !strip) lastStripSearch = performance.now()
      for (const { tab, title, pulse } of searchDue ? horizontalTabs(strip ?? context.renderer.root, strip ? 0 : 6) : []) {
        strip ??= tab.parent ?? undefined
        const color = tab.backgroundColor
        // The horizontal strip blends its colors into opaque RGB, even on a transparent theme.
        // The pulse background is write-only in the host, so clear it every frame
        // (its setter no-ops when unchanged) instead of trying to read it back.
        if (color.a !== 0) {
          changed.set(tab, { original: color, pulse })
          tab.backgroundColor = base
        } else if (!changed.has(tab)) {
          changed.set(tab, { original: color, pulse })
        }
        pulse.backgroundColor = base

        const selected = (title.attributes & TextAttributes.BOLD) !== 0
        const target = selected ? accent : muted
        const reference = selected ? text : muted
        function tint(part: TabText) {
          const current = part.fg
          if (!current) return
          const previous = titleColors.get(part)
          const alreadyTinted = previous && current.equals(previous.applied)
          const original = alreadyTinted ? previous.original : current
          // Keep the host's fades and status colors on inactive tabs, capping
          // hover brightness so only the selected title has the accent.
          if (!selected && original.r <= muted.r && original.g <= muted.g && original.b <= muted.b) return
          activeText.add(part)
          if (previous?.target.equals(target) && previous.original.equals(original)) {
            if (!alreadyTinted) part.fg = previous.applied
            return
          }
          // Tint explicit spans too, preserving the fade on long and scrolling titles.
          const applied = RGBA.fromValues(
            target.r * Math.min(1, original.r / Math.max(reference.r, 1 / 255)),
            target.g * Math.min(1, original.g / Math.max(reference.g, 1 / 255)),
            target.b * Math.min(1, original.b / Math.max(reference.b, 1 / 255)),
            original.a,
          )
          titleColors.set(part, { original, applied, target })
          if (!current.equals(applied)) part.fg = applied
        }
        tint(title)
        for (const part of title.getTextChildren()) {
          if (part instanceof TextNodeRenderable) tint(part)
        }
      }
      restoreTitleColors(activeText)
    }

    const frame = () => {
      updateTabs()
      return FRAME_DONE
    }
    context.renderer.setFrameCallback(frame)
    return () => {
      context.renderer.removeFrameCallback(frame)
      restore()
    }
  },
})

function* horizontalTabs(root: Renderable, depth: number): Generator<{ tab: BoxRenderable; title: TextRenderable; pulse: TabPulse }> {
  for (const node of root.getChildren()) {
    if (!(node instanceof BoxRenderable) || node instanceof ScrollBoxRenderable) continue

    if (node.height === 1 && root.height === 1) {
      const children = node.getChildren()
      const pulse = children.find(
        (child): child is TabPulse => child.id.startsWith("tab_pulse-") && "backgroundColor" in child,
      )
      if (pulse) {
        const title = children
          .flatMap((child) => child.getChildren())
          .find((part) => part.id.startsWith("title_shimmer-"))
        if (title instanceof TextRenderable) {
          yield { tab: node, title, pulse }
          continue
        }
      }
    }

    if (depth > 0) yield* horizontalTabs(node, depth - 1)
  }
}
