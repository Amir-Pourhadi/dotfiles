import type { BoxRenderable, Renderable, RGBA, TextareaRenderable, TextNodeRenderable } from "@opentui/core"

export type Prompt = { input: TextareaRenderable; rail: BoxRenderable; container: BoxRenderable }

/** Owns composer visibility plus the red rail and agent label for Normal-mode drafts. */
export class ComposerView {
  private readonly hidden = new Set<Renderable>()
  private originalRailColor: RGBA | undefined
  private appliedRailColor: RGBA | undefined
  private coloredLabel: { node: TextNodeRenderable; color: RGBA | undefined; applied: RGBA } | undefined

  constructor(private readonly prompt: Prompt) {}

  show() {
    for (const node of this.hidden) {
      if (!node.isDestroyed) node.visible = true
    }
    this.hidden.clear()
  }

  /** Hide the composer box only; the footer row (last child) always stays. */
  hideComposer() {
    // Leave the host in charge of the container's visibility while Find is open.
    const children = this.prompt.container.getChildren()
    const footer = children.at(-1)
    if (footer && this.hidden.delete(footer)) footer.visible = true
    this.hide(children.slice(0, -1))
  }

  hideAll() {
    this.hide(this.prompt.container.getChildren())
  }

  private hide(children: readonly Renderable[]) {
    for (const node of children) {
      if (!node.visible) continue
      node.visible = false
      this.hidden.add(node)
    }
  }

  showNative() {
    this.show()
    this.restoreAppearance()
  }

  showCommand(color: RGBA, label: TextNodeRenderable | undefined) {
    this.show()
    const { rail } = this.prompt
    if (!rail.isDestroyed && !rail.borderColor.equals(color)) {
      this.originalRailColor = rail.borderColor
      rail.borderColor = color
      this.appliedRailColor = color
    }

    if (!label) return
    if (this.coloredLabel?.node !== label) {
      this.restoreLabel()
      this.coloredLabel = { node: label, color: label.fg, applied: color }
    }
    this.coloredLabel.applied = color
    if (!label.fg?.equals(color)) label.fg = color
  }

  restoreAppearance() {
    this.restoreLabel()
    const { rail } = this.prompt
    if (this.originalRailColor && !rail.isDestroyed && rail.borderColor.equals(this.appliedRailColor)) {
      rail.borderColor = this.originalRailColor
    }
    this.originalRailColor = undefined
    this.appliedRailColor = undefined
  }

  private restoreLabel() {
    const colored = this.coloredLabel
    this.coloredLabel = undefined
    if (!colored?.node.parent) return
    if (colored.node.fg?.equals(colored.applied)) colored.node.fg = colored.color
  }
}
