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
type TabPulse = Renderable & { backgroundColor: RGBA }

export default Plugin.define({
  id: "mocha.transparent-tabs",
  setup(context) {
    // The host tab strip is not a public plugin slot. Recheck the layout on upgrade.
    if (context.app.version !== "2.5.1") return

    const changed = new Map<BoxRenderable, { original: RGBA; pulse: TabPulse }>()
    const titleColors = new Map<TabText, { original: RGBA; applied: RGBA }>()

    function restoreTitleColors(active?: ReadonlySet<TabText>) {
      for (const [part, { original, applied }] of titleColors) {
        if (active?.has(part)) continue
        if (!part.isDestroyed && part.fg?.equals(applied)) part.fg = original
        titleColors.delete(part)
      }
    }

    const restore = () => {
      restoreTitleColors()
      for (const [tab, { original, pulse }] of changed) {
        if (tab.isDestroyed || tab.backgroundColor.a !== 0) continue
        tab.backgroundColor = original
        if (!pulse.isDestroyed) pulse.backgroundColor = original
      }
      changed.clear()
    }

    const updateTabs = async () => {
      const { base, raised } = context.theme.background
      if (base.a !== 0 || raised.base.a !== 0) {
        restore()
        return
      }

      for (const tab of changed.keys()) {
        if (tab.isDestroyed) changed.delete(tab)
      }

      const activeText = new Set<TabText>()
      const text = context.theme.text.base
      const accent = context.theme.hue.accent[400]
      for (const { tab, title, pulse } of horizontalTabs(context.renderer.root)) {
        const color = tab.backgroundColor
        if (color.a !== 0) {
          // The horizontal strip blends its colors into opaque RGB, even on a transparent theme.
          changed.set(tab, { original: color, pulse })
          tab.backgroundColor = base
          // The pulse paints its own background while animating, including on hover.
          pulse.backgroundColor = base
        }

        if (!(title.attributes & TextAttributes.BOLD)) continue
        const spans = title.getTextChildren().filter((part) => part instanceof TextNodeRenderable)
        for (const part of [title, ...spans]) {
          const current = part.fg
          if (!current) continue
          const previous = titleColors.get(part)
          const original = previous && current.equals(previous.applied) ? previous.original : current
          // Tint explicit spans too, preserving the fade on long and scrolling titles.
          const applied = RGBA.fromValues(
            original.r * accent.r / Math.max(text.r, 1 / 255),
            original.g * accent.g / Math.max(text.g, 1 / 255),
            original.b * accent.b / Math.max(text.b, 1 / 255),
            original.a,
          )
          activeText.add(part)
          titleColors.set(part, { original, applied })
          if (!current.equals(applied)) part.fg = applied
        }
      }
      restoreTitleColors(activeText)
    }

    context.renderer.setFrameCallback(updateTabs)
    return () => {
      context.renderer.removeFrameCallback(updateTabs)
      restore()
    }
  },
})

function* horizontalTabs(root: Renderable): Generator<{ tab: BoxRenderable; title: TextRenderable; pulse: TabPulse }> {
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

    yield* horizontalTabs(node)
  }
}
