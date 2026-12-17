// The same table drives the Normal-mode bindings and the Space guide.
type ShortcutEntry = readonly [binding: string, title: string, command: string]
const groups: ReadonlyArray<readonly [category: string, entries: readonly ShortcutEntry[]]> = [
  ["Draft", [
    ["i", "Enter Insert mode", "insert"],
    ["/", "Enter Insert mode and type /", "slash"],
    ["@", "Enter Insert mode and type @", "reference"],
    ["e", "Edit draft", "prompt.editor"],
    ["shift+p", "Enter Insert mode and paste", "prompt.paste"],
    ["shift+i", "View draft attachments", "prompt.images.view"],
    ["s", "Stash draft", "prompt.stash"],
    ["p", "Restore latest stash", "prompt.stash.pop"],
    ["shift+s", "List stashes", "prompt.stash.list"],
    ["q", "Manage queued prompts", "session.queued_prompts"],
    ["up", "Recall previous prompt", "history-previous"],
    ["down", "Recall next prompt", "history-next"],
  ]],
  ["Transcript", [
    ["t", "Open timeline", "session.timeline"],
    ["f", "Find in transcript", "session.find"],
    ["j,ctrl+j", "Scroll down one line", "session.line.down"],
    ["k,ctrl+k", "Scroll up one line", "session.line.up"],
    ["[", "Jump to previous message", "session.message.previous"],
    ["]", "Jump to next message", "session.message.next"],
    ["shift+j", "Jump to next user message", "session.message.user.next"],
    ["shift+k", "Jump to previous user message", "session.message.user.previous"],
    ["gg", "Jump to first message", "session.first"],
    ["shift+g", "Jump to last message", "session.last"],
    // In 2.5.1 the page commands move half the viewport; half.page moves one quarter.
    ["ctrl+d", "Scroll down half a page", "session.page.down"],
    ["ctrl+u", "Scroll up half a page", "session.page.up"],
    ["z", "Cycle transcript detail", "session.verbosity.cycle"],
    ["shift+z", "Change thinking block visibility", "session.toggle.thinking"],
    ["shift+e", "Toggle exploration grouping", "session.toggle.exploration_grouping"],
    ["y", "Copy transcript", "session.copy"],
    ["shift+y", "Copy last assistant message", "messages.copy"],
    ["x", "Export transcript", "session.export"],
    ["v", "View session media", "session.media.view"],
  ]],
  ["Sessions and tabs", [
    ["n", "New session", "session.new"],
    ["o", "Open recent sessions and projects", "open.menu"],
    ["shift+o", "List all sessions", "session.list"],
    ["h", "Switch to previous tab", "session.tab.previous"],
    ["l", "Switch to next tab", "session.tab.next"],
    ["shift+h", "Go to first tab", "first-tab"],
    ["shift+l", "Go to last tab", "last-tab"],
    ["u", "Switch to next unread tab", "session.tab.next_unread"],
    ["shift+u", "Switch to previous unread tab", "session.tab.previous_unread"],
    ["w", "Close tab", "session.tab.close"],
    ["shift+w", "Reopen last closed tab", "session.tab.reopen"],
    ...Array.from({ length: 10 }, (_, index): ShortcutEntry =>
      [String((index + 1) % 10), `Switch to tab ${index + 1}`, `session.tab.select.${index + 1}`]),
    ["r", "Rename session", "session.rename"],
    ["shift+f", "Fork session from message", "session.fork"],
    ["shift+x", "Copy session ID", "session.copy.id"],
    ["shift+d", "Change working directory", "session.cd"],
    ["shift+c", "Compact session", "session.compact"],
    ["-", "Undo session message", "session.undo"],
    ["+", "Redo session message", "session.redo"],
  ]],
  ["Tools and panes", [
    ["c,:,ctrl+p", "Open command palette", "command.palette.show"],
    ["d", "Open diff", "diff.open"],
    ["?", "Open /btw", "session.aside"],
    ["shift+b", "Background blocking tools", "session.background"],
    ["b", "Toggle sidebar", "session.sidebar.toggle"],
    ["`", "Toggle terminal pane", "terminal.toggle"],
    ["shift+t", "Focus terminal", "terminal-focus"],
    ["alt+right,tab,shift+tab", "Focus right pane", "pane.focus.right"],
    ["shift+backspace", "Close terminal pane", "terminal.close"],
    ["shift+v", "Play or pause picture-in-picture", "media.pip.toggle"],
  ]],
  ["Agents and models", [
    ["a", "List agents", "agent.list"],
    ["shift+a", "Cycle to next agent", "agent.cycle"],
    ["m", "List models", "model.list"],
    ["shift+n", "Cycle to next recent model", "model.cycle_recent"],
    ["shift+m", "List model variants", "variant.list"],
  ]],
  ["OpenCode", [
    ["shift+r", "Reload configuration", "location.reload"],
    ["shift+q", "Quit OpenCode", "app.exit"],
  ]],
]

export const shortcuts = groups.flatMap(([category, entries]) =>
  entries.map(([bind, title, command]) => ({ bind, title, command, category })))

const unavailable: Record<string, string> = {
  "prompt.images.view": "No attachments in the draft.",
  "prompt.stash": "No draft to stash.",
  "prompt.stash.list": "No stashed drafts.",
  "prompt.stash.pop": "No stashed drafts.",
  "session.queued_prompts": "No queued messages.",
  "terminal-focus": "No terminal pane open.",
  "terminal.close": "No terminal pane open.",
  "variant.list": "No variants for the current model.",
}

export function unavailableShortcut(command: string) {
  const shortcut = shortcuts.find((entry) => entry.command === command)
  return unavailable[command] ?? `${shortcut?.title ?? "This action"} is unavailable here.`
}

export function formatKey(key: string) {
  if (key.length === 1) return key
  const letter = /^shift\+([a-z])$/.exec(key)?.[1]
  return letter ? letter.toUpperCase() : key.split("+").map((part) => part[0].toUpperCase() + part.slice(1)).join("+")
}

export function searchShortcuts<T extends { bind: string; title: string; category: string }>(
  query: string,
  options: readonly T[],
) {
  const text = query.trim()
  if (!text) return [...options]

  const keyQuery = text.replace(/\s*\+\s*/g, "+")
  const words = text.toLowerCase().split(/\s+/)
  const exact: T[] = []
  const matches: T[] = []
  for (const option of options) {
    const keys = option.bind.split(",").flatMap((key) => [key, formatKey(key)])
    // Keep case significant for single letters: t and T do different things.
    const sameKey = (key: string) => keyQuery.length === 1
      ? key === keyQuery
      : key.toLowerCase() === keyQuery.toLowerCase()
    if (keys.some(sameKey)) {
      exact.push(option)
      continue
    }

    const label = `${option.title} ${option.category}`.toLowerCase()
    if (words.every((word) => label.includes(word)) ||
        (keyQuery.length > 1 && keys.some((key) => key.toLowerCase().startsWith(keyQuery.toLowerCase())))) {
      matches.push(option)
    }
  }
  return [...exact, ...matches]
}
