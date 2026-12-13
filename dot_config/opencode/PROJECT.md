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

The OpenCode leader is `Ctrl+X`, sent by the keyd `K+D` chord. Use
`leader d` for `/diff`, `leader ?` for `/btw`, and `leader f` or `/find`
to search the current session transcript. Session search requires the
`experimental.session-find` CLI setting. Use `leader s` to stash a draft,
`leader p` to restore the latest stash, and `leader h` to list stashes.
OpenCode status has no keybinding; use `/status`.

Vim-style navigation complements the leader bindings without consuming
typed letters in the prompt: the transcript scrolls with `Alt+j/k` (line,
in addition to the default `Ctrl+Alt+e/y`) and `Alt+n/p` (next/previous
message), tabs switch with `Alt+l/h`, the diff viewer navigates files
with bare `n`/`p` and hunks with `Ctrl+n/p`, and the which-key panel
takes bare `h`/`l`. No `Alt+Shift` letter bindings are
used anywhere in OpenCode, because Sway's `grp:alt_shift_toggle` switches
the keyboard layout on that chord. In the `/` and `@` autocomplete popup,
`Ctrl+n`/`Ctrl+p` and the arrows move through suggestions; bare `hjkl`
stays text there so file names remain filterable.

Select-style dialogs (models, sessions, command palette) open in a vim
normal mode provided by `plugins/vim-dialog/tui.ts`: `j`/`k` move,
`h`/`l` page, `gg`/`G` jump to the first/last item,
`q` closes, and Enter submits. Press `/` or `i` to focus the search input and
type, and `Esc` to return to normal mode. The plugin only activates for
dialogs with a search input and a scrollable list, and depends on the
OpenCode 2.5.1 dialog layer like the other plugins. To disable it, add
`"-vim.dialog"` to the `plugins` list in `cli.json`.

## Permissions

Chezmoi manages the global `opencode.json` alongside `cli.json`.
The server allows routine shell commands and asks for `rm` and `sudo`.
The TUI prompts for those requests. Allowed commands need no approval
and can continue in inactive tabs.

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

The prompt's autocomplete list uses the same clearing for its own area,
so slash commands and their descriptions don't overlap the transcript.
The plugin depends on the OpenCode 2.5.1 dialog and autocomplete layouts.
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
