# OpenCode

The global terminal settings select `mocha-transparent` in dark mode. Chezmoi
deploys `private_cli.json` as `~/.config/opencode/cli.json` and installs the theme
under `~/.config/opencode/themes/`.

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
with bare `n`/`p` and hunks with `Ctrl+n/p`, and the which-key panel
takes bare `h`/`l`. No `Alt+Shift` letter bindings are
used anywhere in OpenCode, because Sway's `grp:alt_shift_toggle` switches
the keyboard layout on that chord. In the `/` and `@` autocomplete popup,
`Ctrl+n`/`Ctrl+p` and the arrows move through suggestions; bare `hjkl`
stays text there so file names remain filterable.

### Prompt Modes

The home and session prompts start in Normal mode. With an empty draft the
composer box is hidden (the footer stays), leaving more room for the
transcript; with a draft the box stays visible with a red rail and red agent
label. Press `i` to show the composer and edit the draft, `/` or `@` to start
command or reference completion, or `!` to enter shell mode. Insert mode uses
the native Build
and Plan colors. `Alt+q` queues a draft in Insert mode; `Alt+Enter` also
works when the terminal reports it as a distinct chord.
`Esc` dismisses autocomplete first, then returns to Normal without clearing
the draft. An accepted message returns the prompt to Normal; a rejected send
keeps the draft in Insert. `Enter` only submits in Insert mode. Switching
tabs always returns to Normal mode.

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
| `t` / `T` / backtick | Open the timeline / focus the terminal / toggle the terminal |
| `Tab` / `Shift+Tab`, `Alt+Left` / `Alt+Right` | Switch between the session and a docked pane |
| `Space`, `c` / `:` / `Ctrl+p` | Show grouped shortcuts / search commands |

The full key map is in `plugins/vim-prompt/shortcuts.ts`. A focused terminal
keeps bare `Tab` for shell completion; use `Shift+Tab` or `Alt+Left` to return,
or `Alt+Backspace` to close the terminal pane.
Search Shortcuts by action, or prefix with `/` (for example `/t`, `/gg`)
to search keybinds. `Space` closes
the guide while browsing and inserts a space while its search field is focused.
Pressing `p` asks before replacing an existing draft. Unavailable shortcuts
show a short message, such as “No queued messages.”

Inside tmux, `/editor` and `e` in Normal mode open the draft in
the bottom third of the window, with the live OpenCode conversation above.
OpenCode returns to Normal mode and hides its composer while the split is
open. When the editor closes, the original prompt returns to Insert mode so
you can review and send the draft. If the original draft changed or its tab
closed, the edited copy is saved separately. Tracked drafts are preserved as
far as the host allows: pasted text is expanded into the temp file (its
attachment marker is consumed, as in the built-in editor), while file, agent,
and skill mention labels are realigned onto the edited text. Sessions outside
tmux use OpenCode's built-in editor.

`plugins/vim-prompt/tui.ts` is limited to 2.5.1 because it depends on the
host prompt layout. Diff, search, questions, and permission prompts keep
their own bindings. To disable prompt modes, add `"-vim.prompt"` to the
`plugins` list in `cli.json`.

### Searchable Dialogs

Select-style dialogs (models, sessions, command palette) open in a vim
normal mode provided by `plugins/vim-dialog/tui.ts`: `j`/`k` move,
`h`/`l` page, `gg`/`G` jump to the first/last item,
`q` closes, and Enter submits. Press `/` or `i` to focus the search input and
type, and `Esc` to return to normal mode. The plugin only activates for
dialogs with a scrollable list (search input optional, e.g. the variant
picker), and depends on the
OpenCode 2.5.1 dialog layer like the other plugins. To disable it, add
`"-vim.dialog"` to the `plugins` list in `cli.json`.

## Permissions

Chezmoi manages the global `opencode.json` alongside `cli.json`.
The server allows routine shell commands and asks for `rm` and `sudo`.
The TUI prompts for those requests. Allowed commands need no approval
and can continue in inactive tabs.

## Context7

Context7 uses OAuth. Run `/mcps`, select `context7`, and sign in through
your browser. Choose the Context7 teamspace whose quota you want to use.

## Desktop Notifications

`plugins/dunst-notifications/index.ts` sends desktop alerts through `notify-send`
from the local OpenCode service. The session name is the title, and the alert
text says whether a response is ready, a request failed, or input or approval
is needed. Alerts work independently of terminal focus or tmux. Like the
built-in notifier, the plugin skips a root session's completion alert while
a direct subagent is still running; the subagent's result wakes its parent
for another turn.

The companion TUI plugin records open sessions in its tmux pane. When it can
match that pane's tmux client to WezTerm and Sway, the notification offers
**Focus OpenCode** on left click. The helper uses the client's TTY to find
and activate the WezTerm pane, even in a background terminal tab. It selects
the named OpenCode tab through the owning TUI's local socket and brings its
window forward. Fuzzel's notification history can run the same action using
the archived session ID. Both use
`~/.local/bin/opencode-notification-focus`. Notification popups show the
OpenCode icon with a small status badge. Built-in sounds remain enabled for
all event types.

OpenCode's own Fuzzel menu (`$mod+space`, then `o`) uses those same local
sockets to list all open tabs grouped by tmux session, with tabs needing a
response first.

## Panels

The diff viewer opens full screen. Press `f` to switch the current viewer
between full screen and a side pane when the terminal is wide enough.
`plugins/mocha-panels/tui.ts` keeps that switch local to the current review
and draws muted vertical dividers beside chat, vertical tabs, and the diff
file tree on transparent themes. Chat shares the same divider with the
docked diff viewer, terminal, and sidebar.

The plugin depends on the OpenCode 2.5.1 pane layout. To disable it,
add `"-mocha.panels"` to the `plugins` list in `cli.json`.

## Dialogs and Autocomplete

On transparent themes, `plugins/mocha-dialog-dimming/tui.ts` dims the content
around a dialog, clears the text under the panel to the terminal's default
background, and outlines the panel with a muted border. This keeps the
wallpaper visible through the dialog and its labels readable.

The prompt's autocomplete list and in-app notification toasts use the same
clearing for their own areas, so their text doesn't overlap the transcript.
The plugin depends on the OpenCode 2.5.1 overlay layouts.
To disable it, add `"-mocha.dialog-dimming"` to the `plugins` list in
`cli.json`.

## Chat Dividers and Attachment Badges

OpenCode 2.5.1 uses background colors for the left rails on thinking and tool
blocks, making those rails disappear with a transparent theme. The local TUI
plugin `plugins/mocha-chat-rails/tui.ts` gives those existing rails the theme's
border color. User-message accents and section backgrounds stay as they are.

The same plugin gives skill, file, and directory badges a readable foreground.
OpenCode uses the transparent message background for the badge text by default.

The plugin is limited to 2.5.1 because the transcript layout is internal to
OpenCode. After upgrading, verify the transcript and its compact and expanded
views before updating the version guard. To disable the plugin, add
`"-mocha.chat-rails"` to the `plugins` list in `cli.json`.

## Session Tabs

OpenCode 2.5.1 blends horizontal tab backgrounds into opaque RGB, even with a
transparent theme. The local TUI plugin `plugins/mocha-transparent-tabs/tui.ts`
clears those fills and colors the bold active title mauve. Tab status
animations use the canvas color as their base so hovering a running tab keeps
the title readable. The plugin is version-gated because it relies on the
internal tab strip layout. To disable it, add
`"-mocha.transparent-tabs"` to the `plugins` list in `cli.json`.
