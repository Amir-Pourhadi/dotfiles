# tmux

## Overview

A minimal tmux configuration integrated with WezTerm, Zsh, and Catppuccin Mocha.

Priorities:

- Predictable keyboard-driven navigation.
- Manually controlled window names.
- Icons declared per window in the session layout.
- A minimal directory-focused status bar.
- Minimal plugin dependencies.

## Architecture

- `tmux.conf`: Loader that sources the modules in order, then starts TPM.
- `config.d/00-core.conf`: Prefix, mouse, terminal, and clipboard settings.
- `config.d/10-plugins.conf`: Plugin declarations and Catppuccin theme options.
- `config.d/20-status-layout.conf`: Status line layout and window/directory text.
- `config.d/30-navigation.conf`: Window options and pane bindings.
- `config.d/40-input.conf`: Key tables, vi modes, and alerts.
- `config.d/50-sessions.conf`: Layout restore binding.
- `config.d/60-theme.conf`: Post-TPM tab styling and prefix indicator.
- `sessions.conf`: Declarative session and window layout.
- `scripts/sessions.sh`: Idempotent layout creation.
- `scripts/directory.sh`: Git-aware directory display.
- `scripts/check.sh`: Repeatable validation of files, syntax, declared icons,
  layout restore, directory display, and live server state.
- `ICONS.md`: Repository-only reference of all Nerd Font glyph names.
- `systemd/user/tmux-sessions.service`: Restores the layout at login.

Modules are numbered so the load order is explicit; TPM starts last so plugin
options are set before the theme loads. The `executable_` chezmoi source
prefixes preserve executable permissions.

TPM-managed plugins are runtime dependencies and are not tracked in this repository.

## Plugins

- TPM: Plugin management.
- Catppuccin/tmux: Mocha theme and status modules.

Sensible defaults are set explicitly in the core and window modules instead of
loading a plugin, so vi keys in the command prompt are not overridden.

Session layout is restored by a declarative script, not a plugin.

### Initialization Order

1. Declare plugins and configure Catppuccin and the status line.
2. Start TPM if installed. TPM loads Catppuccin once, and the status line
   expands its directory module when it renders.

## Keybindings

Prefix: `M-Space`

| Binding                 | Action               |
| ----------------------- | -------------------- |
| `Prefix + h/j/k/l`      | Navigate panes       |
| `Ctrl + h/j/k/l`        | Navigate panes (forwards to vim; `Ctrl+j/k` also to opencode) |
| `Alt + Arrow`           | Resize panes         |
| `Prefix + vertical bar` | Horizontal split     |
| `Prefix + -`            | Vertical split       |
| `Prefix + c`            | New window named `shell` in current directory |
| `Prefix + C`            | New named window     |
| `Prefix + z`            | Toggle pane zoom     |
| `Prefix + x`            | Kill pane            |
| `Prefix + r`            | Reload configuration |
| `Prefix + ,`            | Rename window        |
| `Prefix + S`            | Restore session layout (with confirmation) |
| `Prefix + s`            | Session picker (`1`–`9`, then `Alt+a`–`Alt+z`; `j`/`k` to navigate) |

The session picker's preview frame and labels use the terminal background.

Copy mode uses vi keys: `v` selects, `y` or `Enter` copies via OSC52,
`C-v` toggles rectangle selection, `q` and `Escape` clear the selection.

`get-clipboard request` forwards clipboard queries to the attached terminal
instead of replying from tmux's paste buffer. WezTerm ignores OSC 52 clipboard
reads; use its `Ctrl+Shift+V` paste binding for text from the desktop clipboard.

Splits inherit the current pane's working directory.

## Window Management

Window names are manually controlled.

- Automatic renaming is disabled.
- Application-driven renaming is disabled.
- Catppuccin reads each window's `@icon`, set from `sessions.conf`.
- Windows without `@icon` use the oct-terminal glyph as a fallback.
- New sessions start with a temporary `shell` window that the first declared
  window renames; `Prefix+c` also creates windows named `shell`. Declared
  window names are preserved.

## Icon Catalog

`ICONS.md` is a repository-only reference (ignored by chezmoi). It lists glyph
names from the current Nerd Fonts release that are present in Maple Mono NF, in
an aligned three-column table.

```bash
rg package dot_config/tmux/ICONS.md
rg 'oct-terminal' dot_config/tmux/ICONS.md
```

Use the glyph from the first column as the `icon=` value in `sessions.conf`.
`check.sh` validates every declared glyph against that column and reports any
typo before deployment. Because `ICONS.md` is ignored by chezmoi, the check
reads it from the config directory or the repository source and skips the test
with a note if neither is available.

## Session Layout

`sessions.conf` defines the layout. Only a window name is mandatory:

```text
session "<name>" ["<dir>"]
  window "<name>" [icon="<glyph>"] [dir="<dir>"] [run="<command>"]
```

`icon` falls back to the oct-terminal glyph, `dir` defaults to the session
directory, and `run` is sent once when the window is first created; omitting it
leaves a plain zsh. Paths may use `~` or `$HOME`.

The current layout:

| Session   | Window  | Icon        | Startup command |
| --------- | ------- | ----------- | --------------- |
| `system`  | update  | `󰏕`         | `nm-online -q -t 30 && dnfnet --refresh check-update` |
| `system`  | files   | `󰝰`         | `yazi` |
| `system`  | monitor | ``         | `btop` |
| `system`  | logs    | `󰯁`         | `journalctl -b -p warning` |
| `system`  | about   | ``         | `fastfetch` |
| `dotfiles`| ai      | `󰚩`         | — |
| `dotfiles`| editor  | ``         | — |
| `dotfiles`| shell   | ``         | — |
| `tunnel`  | ai      | `󰚩`         | — |
| `tunnel`  | editor  | ``         | — |
| `tunnel`  | shell   | ``         | — |

The network wait avoids starting `dnf` before NetworkManager reports a
connection; if the wait times out the check is skipped. `dnfnet` uses the
same direct-first, Throne-fallback behavior as the
[Zsh `up` shortcut](../zsh/PROJECT.md#key-behavior).

The `dotfiles` and `tunnel` sessions start in `~/dotfiles` and
`~/Projects/tunnel`, respectively.
Their windows open plain shells. The `shell` icon is declared explicitly so
the fallback glyph is visible in the layout source.

`tmux-sessions.service` runs the layout script at graphical login after `sway-session.target`, so sessions are recreated after shutdown. The script only creates what is missing and never deletes sessions or windows. After renaming a live session or window, update `sessions.conf` to match so the next restore does not create a duplicate.

## Status Bar

- Catppuccin Mocha.
- Two-tone rounded window tabs with per-window icons and matching caps.
- Transparent status background.
- Directory module on the right with the theme's default colors.
- While the prefix is held, the directory pill turns red and shows the Apple
  command-key glyph; the path text stays unchanged.
- Empty left side.

The directory display prefers the Git repository root and otherwise displays
paths relative to HOME.

## Terminal Integration

Terminal features that Catppuccin does not declare are appended in
`60-theme.conf` after TPM loads: `extkeys`, `RGB`, `sync`, `hyperlinks`, and
`osc7`. Extended keys give Neovim unambiguous modified-key sequences, which
keeps the vim-aware `Ctrl+h/j/k/l` bindings predictable. `allow-passthrough on`
lets pane programs use terminal features such as links and images directly.

Activity monitoring is intentionally off. Your `btop` and `yazi` windows
produce continuous output, so highlighting them as active would be constant
noise.

## Dependencies

- tmux
- Bash
- Git
- TPM
- Catppuccin/tmux
- systemd user session (`sway-session.target`)
- Nerd Font glyph support
- `nm-online` from NetworkManager (update window network wait)
- `realpath`, `mktemp`, and `grep` from coreutils/GNU grep (validation script)

## Validation

Run the repeatable check before and after deployment:

```bash
~/.config/tmux/scripts/check.sh
# Validate a staging directory instead of the deployed config:
~/.config/tmux/scripts/check.sh ~/dotfiles/tmp-config/.config/tmux
# Compare the running server against sessions.conf without killing it:
~/.config/tmux/scripts/check.sh --live
```

The default run checks required files, shell syntax, declared icons, and then
loads the config in an isolated tmux server, runs the layout script twice to
prove idempotency, and verifies the directory script. The isolated server is
always killed afterward. It does not touch the live tmux server.

`--live` reports missing sessions or windows and `@icon` values that differ from
the declarations. It checks windows by ID, so it also notes duplicate window
names and ad-hoc windows that are not in `sessions.conf`; a manual rename would
otherwise create a duplicate on the next restore. It never kills or modifies
the running server.

Also inspect `@icon` rendering, the oct-terminal fallback, and directory display
inside and outside Git repositories by eye. Review the chezmoi source/target diff
before deployment. Follow the explicit-approval requirement in the root
`AGENTS.md`.
