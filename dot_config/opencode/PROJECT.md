# OpenCode

The global terminal settings select `mocha-transparent` in dark mode. Chezmoi
deploys `private_cli.json` as `~/.config/opencode/cli.json` and installs the theme
under `~/.config/opencode/themes/`.

The custom theme is dark-only; use OpenCode's default light theme if you
switch modes.

The theme uses Catppuccin Mocha and the saturated accents from
[`wezterm.lua`](../wezterm/wezterm.lua). The canvas, raised panels, and unchanged
diff rows leave the terminal background visible. Added and removed rows use
low-alpha green and coral tints, including the line-number gutter. OpenCode
outputs those tints as RGB terminal colors; WezTerm controls the opacity of
colored cells separately from the window background.

Existing rails and dividers use muted gray; focus, selection, and search use
translucent highlights. Destructive controls use a coral tint that is stronger
when a delete confirmation is selected.

## Keybindings

OpenCode has no leader key. Press `Esc` to return to Normal mode for direct
shortcuts, `Space` to see the available shortcuts, or `Ctrl+p` to search all
commands. OpenCode status has no keybinding; use `/status`. The tmux prefix
is separate.

The alternate navigation bindings work without consuming
typed letters in the prompt: the transcript scrolls with `Alt+j/k` (line,
in addition to the default `Ctrl+Alt+e/y`) and `Alt+n/p` (next/previous
message), tabs switch with `Alt+l/h`, the diff viewer navigates files
with bare `n`/`p` and hunks with `Ctrl+n/p`. In the which-key panel, `j`/`k`
scroll, `h`/`l` switch groups, and `gg`/`G` jump to the ends. Their alternate
bindings are `Ctrl+Alt+Down/Up` or `Ctrl+Alt+n/p`, `Ctrl+Alt+Left/Right` or
`Ctrl+Alt+[` / `Ctrl+Alt+]`, and `Ctrl+Alt+Home/End`, respectively.
No `Alt+Shift` letter bindings are
used anywhere in OpenCode, because Sway's `grp:alt_shift_toggle` switches
the keyboard layout on that chord. In the `/` and `@` autocomplete popup,
`Ctrl+n`/`Ctrl+p` and the arrows move through suggestions; bare `hjkl`
stays text there so file names remain filterable.

### Prompt Modes

The home and session prompts start in Normal mode, marked by the Apple
Command icon from Maple Mono NF in the footer. With an empty draft the
composer box is hidden, leaving more room for the transcript; with a draft it
shows a red rail and red agent label. Press `i` to edit the draft, `/` or `@`
to start command or reference completion, or `!` to enter shell mode. Insert mode
uses the native Build and Plan colors and has no footer label.
`Alt+q` queues a draft in Insert mode; `Alt+Enter` also
works when the terminal reports it as a distinct chord.
`Esc` dismisses autocomplete first, then returns to Normal without clearing
the draft, even while the agent is running. Pressing `Esc` in Normal mode
while the agent runs arms the interrupt without leaving Normal; pressing
it again within a few seconds confirms and interrupts in place (an early
interrupt takes the sent prompt back as a draft). An accepted message returns
the prompt to Normal; a rejected send keeps the draft in Insert. `Enter` only
submits in Insert mode. Switching tabs always returns to Normal mode.

| Normal Keys | Action |
|---|---|
| `j` / `k` | Scroll down / up one line |
| `↑` / `↓` | Recall the previous / next prompt into the composer |
| `[` / `]` | Jump to the previous / next message |
| `Ctrl+u` / `Ctrl+d` | Scroll up / down half a page |
| `gg` / `G` | Jump to the first / last message |
| `h` / `l`, `H` / `L`, `1`–`9` / `0` | Previous / next tab, first / last tab, numbered tabs |
| `d` / `f` / `?` | Open diff / find in the transcript / open `/btw` |
| `s` / `p` / `S` | Stash the draft / restore the latest stash / list stashes |
| `e` | Open the draft in the editor |
| `t` / `T` | Open the timeline / jump to the last user message |
| `Shift+Backspace` | Go to the parent session |
| `a` / `A` | List agents / cycle to the next agent |
| `z` / `Z` | Cycle transcript verbosity (low → medium → high) / toggle thinking visibility |
| `Tab` / `Shift+Tab`, `Alt+Left` / `Alt+Right` | Switch between the session and a docked pane |
| `Space`, `c` / `:` / `Ctrl+p` | Show grouped shortcuts / search commands |

The full key map is in [`plugins/vim-prompt/shortcuts.ts`](plugins/vim-prompt/shortcuts.ts).
In the guide, press `/` or `i` to focus the search field. Search by action, or
type a query starting with `/` (for example `/t` or `/gg`) to search keybinds.
`Space` closes the guide while browsing and types a space while the search
field is focused. `z` and `Z` save their selections in `cli.json`. The repository
defaults are low verbosity and hidden thinking blocks, which keep long-session
scrolling and message jumps cheap; cycle up with `z`/`Z` when needed.
Pressing `p` asks before replacing an existing draft. Unavailable shortcuts
show a short message, such as “No queued messages.”

Inside tmux, `/editor` and `e` in Normal mode open the draft below the live
conversation. The split starts at one third of the window and remembers its
resized height across TUI restarts. It launches `$VISUAL`, then `$EDITOR`, then
`nvim`. Editor commands accept quoted and escaped arguments. Use an absolute
path if the executable is outside `PATH`; `~` and `$VAR` are passed literally.
OpenCode returns to Normal mode and hides its composer while the split is
open. In Neovim/Vim it starts in Insert mode at the end of the draft, and
saving the draft (`:w`) closes the editor pane and sends the prompt.
Closing without saving returns the draft to the composer in Insert mode
for review. If the original draft changed or its tab closed, the edited
copy is saved separately.
Tracked drafts are preserved as
far as the host allows: pasted text is expanded into the temp file (its
attachment marker is consumed, as in the built-in editor), while file, agent,
and skill mention labels are realigned onto the edited text. Folded paste
chips use a high-contrast color pair. Sessions outside
tmux use OpenCode's built-in editor.

`plugins/vim-prompt/tui.ts` is limited to 2.7.0 because it depends on the
host prompt layout. On a version mismatch it displays an upgrade notice
and leaves native prompt behavior active. Diff, search, questions, and
permission prompts keep their own bindings. To disable prompt modes, add
`"-vim.prompt"` to the `plugins` list in `cli.json`.

### Searchable Dialogs

Select-style dialogs (models, sessions, command palette) open in a vim
normal mode provided by `plugins/vim-dialog/tui.ts`: `j`/`k` move,
`h`/`l` page, `gg`/`G` jump to the first/last item,
`q` closes, and Enter submits. Press `/` or `i` or click the search field
to enter Insert mode, then `Esc` to return to Normal mode. Only select
dialogs with a list use these keys; a search field is optional. The
plugin depends on the OpenCode 2.7.0 dialog layer. To disable it, add
`"-vim.dialog"` to the `plugins` list in `cli.json`.

## Permissions

Chezmoi manages the global `opencode.json` alongside `cli.json`.
Permissions use the native V2 ordered `permissions` array; the last matching
rule wins, so the specific exceptions follow the broad rules.
The server allows routine shell commands and asks before removals outside
`/tmp` (`rm`/`find -delete` whose first target is under `/tmp` are allowed),
elevation, Git resets, cleans and force pushes, recursive ownership or mode
changes, and several disk-writing commands. It checks pipeline stages separately, so
bare `sh`, `bash`, or `zsh`, those commands with `-s` or `-c`, and other deletion or
inline-code routes (`unlink`, `shred`, `truncate`, `mv -f`, `node -e`, `python -c`,
`find -exec`) ask even after a download. Reads of `.env` files and their variants,
key material, and files under `~/.ssh/` also ask; `.env.example` is allowed by the
last matching rule. The TUI prompts for approval. Allowed commands can continue
in inactive tabs. Playwright MCP is pinned and disabled by default.

## Context7

Context7 uses OAuth. Run `/mcps`, select `context7`, and sign in through
your browser. Choose the Context7 teamspace whose quota you want to use.

## Desktop Notifications

`plugins/dunst-notifications/index.ts` sends desktop popups through
`notify-send` from the local OpenCode service (`--app-name=OpenCode`). The
session name is the title, and the alert text says whether a response is
ready, a request failed, or input or approval is needed. Alerts work
independently of terminal focus or tmux. Like the built-in notifier, the
plugin skips a root session's completion alert while a direct subagent is
still running; the subagent's result wakes its parent for another turn.
Dunst replaces a repeated alert of the same kind for the same session.
Built-in system notifications stay off (`attention.notifications: false`);
built-in sounds remain enabled for all event types.

OpenCode popups are transient: the `dunst-archive` helper excludes
`OpenCode` notifications, so they never enter the notification history.
That history therefore no longer accumulates session alerts; the Fuzzel
session menu below is the persistent record. Entries archived before the
exclusion can still offer the same focus action.

The TUI plugin `plugins/session-inbox/tui.ts` records open sessions in its
tmux pane (`@opencode-notification-sessions`) and serves a local socket with
the session inbox (`GET /inbox`: id, status, title, project) and tab
selection (`POST /{sessionID}`). Status is derived per session family:
pending permission or form first, then error, ready, or unread. When a
popup can be matched to a terminal window, left-clicking it runs
**Focus OpenCode**: the helper `~/.local/bin/opencode-notification-focus`
matches the pane's tmux client to WezTerm and Sway, uses the client's TTY
to find and activate the WezTerm pane even in a background terminal tab,
selects the named OpenCode tab through the TUI's socket, and brings its
window forward. Notification popups show the OpenCode icon with a small
status badge.

OpenCode's own Fuzzel menu (`$mod+space`, then `o`) reads those sockets
through `~/.local/bin/opencode-notification-focus --inbox` to list all open
tabs grouped by tmux session, with tabs needing a response first, and uses
the same focus action for the chosen tab.

## Panels

The diff viewer opens full screen. Press `f` to switch the current viewer
between full screen and a side pane when the terminal is wide enough.
`plugins/mocha-panels/tui.ts` keeps that switch local to the current review
and draws muted vertical dividers beside chat, vertical tabs, and the diff
file tree on transparent themes. Chat shares the same divider with the
docked diff viewer and sidebar.

The plugin depends on the OpenCode 2.7.0 pane layout. To disable it,
add `"-mocha.panels"` to the `plugins` list in `cli.json`.

## Dialogs and Autocomplete

On transparent themes, `plugins/mocha-dialog-dimming/tui.ts` dims the content
around a dialog, clears the text under the panel to the terminal's default
background, and outlines the panel with a muted, rounded border. This keeps the
wallpaper visible through the dialog and its labels readable.

The prompt's autocomplete list and in-app notification toasts use the same
clearing for their own areas, so their text doesn't overlap the transcript.
The plugin depends on the OpenCode 2.7.0 overlay layouts.
To disable it, add `"-mocha.dialog-dimming"` to the `plugins` list in
`cli.json`.

## Chat Dividers and Attachment Badges

OpenCode 2.7.0 uses background colors for the left rails on thinking and tool
blocks, making those rails disappear with a transparent theme. The local TUI
plugin `plugins/mocha-chat-rails/tui.ts` gives those existing rails the theme's
border color. User-message accents and section backgrounds stay as they are.

The same plugin gives skill, file, and directory badges a readable foreground.
OpenCode uses the transparent message background for the badge text by default.

The plugin is limited to 2.7.0 because the transcript layout is internal to
OpenCode. After upgrading, verify the transcript and its compact and expanded
views before updating the version guard. To disable the plugin, add
`"-mocha.chat-rails"` to the `plugins` list in `cli.json`.

## Session Tabs

OpenCode 2.7.0 blends horizontal tab backgrounds into opaque RGB, even with a
transparent theme. The local TUI plugin `plugins/mocha-transparent-tabs/tui.ts`
clears those fills, colors the bold active title mauve, and keeps inactive
titles muted. Tab status
animations use the canvas color as their base so hovering a running tab keeps
the title readable. The plugin is version-gated because it relies on the
internal tab strip layout. To disable it, add
`"-mocha.transparent-tabs"` to the `plugins` list in `cli.json`.

## Validation

From the repository root, `python3 tools/check.py` builds the plugins and
runs the prompt helper tests. To type-check against the pinned host APIs:

```sh
bun install --cwd tools/opencode --frozen-lockfile
bun check -p tools/opencode
```

`python3 tools/opencode_tui_smoke.py` runs a real TUI in an isolated tmux
session with a fixture model. Run it with `guide`, `variant`, `shell`,
`split`, `metadata`, `paste`, `queue`, `toast`, `tabs`, `diff`, `rails`, `interrupt`, `inbox`, or `notifications`
to exercise those workflows.
Update the fixture and verify the host layouts before changing version guards.
