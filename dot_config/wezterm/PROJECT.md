# WezTerm

WezTerm is the terminal for the Sway session. `wezterm.lua` deploys to
`~/.config/wezterm/wezterm.lua`; its default program attaches to the `system`
tmux session or creates it if needed. Commands passed after `wezterm start --`,
such as terminal applications launched by Fuzzel, run directly.

`Ctrl+Shift+Enter` opens a standalone Zsh window for tasks outside tmux.

## Appearance and Persian Text

- Maple Mono NF v7.9 (hinted) at 16 pt, with ligatures enabled.
- [Vazir Code](https://github.com/rastikerdar/vazir-code-font/releases/tag/v1.1.2)
  for Persian and Noto Color Emoji for emoji. Install `Vazir-Code.ttf` in
  `~/.local/share/fonts/` on a fresh machine.
- Catppuccin Mocha with more saturated ANSI colors, including coral red and
  golden yellow, on a black background at 88% opacity.
- No decorations, tab bar, or added padding. Centered content balances any
  leftover pixels; use a recent nightly build that supports
  `window_content_alignment`.
- Automatic bidirectional layout with a left-to-right default. Neovim uses
  `termbidi` to delegate layout to WezTerm. Cursor and selection behavior can
  still vary in mixed-direction lines.

## Validation

From the repository root:

```sh
wezterm --config-file "$PWD/dot_config/wezterm/wezterm.lua" show-keys
wezterm --config-file "$PWD/dot_config/wezterm/wezterm.lua" ls-fonts --text '<=>'
wezterm --config-file "$PWD/dot_config/wezterm/wezterm.lua" ls-fonts --text 'سلام فارسی، می‌روم'
```
