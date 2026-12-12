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

## Dialogs

Dialogs use a black fill to keep the underlying transcript from showing
through menu rows. OpenCode 2.5.1's backdrop paints the transparent canvas
black when a dialog opens. The local TUI plugin
`plugins/mocha-dialog-dimming/tui.ts` dims the content behind the dialog
instead, leaving the terminal background visible around it. The plugin
depends on the internal dialog layout and is version-gated. To disable it,
add `"-mocha.dialog-dimming"` to the `plugins` list in `cli.json`.

## Chat Dividers

OpenCode 2.5.1 uses background colors for the left rails on thinking and tool
blocks, making those rails disappear with a transparent theme. The local TUI
plugin `plugins/mocha-chat-rails/tui.ts` gives those existing rails the theme's
border color. User-message accents and section backgrounds stay as they are.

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
