# TODO

Project roadmap for building and maintaining the dotfiles repository.

## 1. Repository Foundation

- [x] Initialize a fresh chezmoi source repository.
- [x] Configure Git and commit signing.
- [x] Add repository-wide `AGENTS.md`.
- [x] Add `.chezmoiignore`.
- [x] Add `README.md`.
- [x] Create shared project documentation.
- [x] Establish the repository architecture.
- [x] Configure and verify the GitHub remote.

## 2. Configuration Projects

- [x] Fuzzel
- [x] Dunst
- [x] Sway
- [x] Wallpaper automation (scripts and systemd user units)
- [x] Neovim
- [x] OpenCode theme and TUI plugins for 2.7.0
- [x] WezTerm
- [x] tmux
- [x] Zsh
- [x] Waybar
- [x] keyd
- [x] GTK (GTK3 and GTK4)
- [x] aria2
- [x] Proxychains-NG configuration

## 3. System Integration

- [x] Review configuration dependencies.
- [x] Review autostart and service integration.
- [x] Verify configuration compatibility.
- [x] Test chezmoi deployment.
- [x] Review backup and recovery procedures.
- [x] Configure and verify the Proxychains DNS daemon systemd service.

## 4. Finalization

- [x] Review and update documentation.
- [x] Remove obsolete local backup after successful verification.
- [x] Perform a final repository audit.

## 5. Desktop polish

- [x] Remove the Fuzzel power menu and its Sway Run-mode shortcut.
- [x] Upgrade the Waybar Sway mode indicator. Give Run, Go, Move, Open, Window,
  and Utils distinct icons and colors. Show a styled shortcut panel below
  the bar after two seconds and keep it visible until the mode changes.
  Keep the help in sync with the Sway bindings.
- [x] Keep ligatures enabled with hinted Maple Mono NF v7.9; verify `<=>`
  shaping in WezTerm at 16 pt.
- [x] Make the tmux status line transparent while keeping the rounded window
  tabs, using Catppuccin's `@catppuccin_status_background` option.
- [x] Upgrade tmux with modular config, a declarative layout restored at login,
  vim-aware navigation, Catppuccin status styling, and a repeatable check
  script.

## 6. Graceful shutdown

- [x] Add the `graceful-poweroff` script and its Sway power-key binding.
- [x] Track the logind power-key and lid overrides, the pre-shutdown flush
  unit, and the stop-timeout drop-ins under `etc/systemd/`.
- [x] Document the shutdown chain in `PROJECT.md` and `SETUP.md`.
- [x] Install the initial system files and verify cancellation and short-press
  shutdown in a real session.
- [x] Deploy the updated timeout drop-ins and shutdown sequence. Verified a
  last-second cancel, the normal shutdown sequence, and the long-press fallback.
- [x] Shorten the power-off countdown to three seconds.

## 7. Media mode

- [x] Add a `$mod+p` Media mode with auto play/pause, explicit play/pause via
  Fuzzel, track navigation, stop, seek, and track info.
- [x] Add `media-control` with player discovery, playing-first selection, and a
  last-controlled fallback.
- [x] Show track info with cover art after next/previous and report players
  without seek support.
- [x] Add loop cycling on `o`, shuffle toggling on `s`, and track-link copying
  on `c`.
- [x] Show album info and friendly player names in track notifications.
- [x] Notify when a player's track title or artist changes.
- [x] Retry and cache late cover art, and show notification covers as circles.
- [x] Add an app mute picker for open playback streams, including apps without MPRIS.
- [x] Share Catppuccin SVGs across Media pickers and desktop notifications.
- [x] Add the Media icon, help rows, and CSS color to the Waybar mode helper.
- [x] Document the mode in Sway and Waybar project documentation.

## 8. GTK4 renderer on Haswell

- [x] Disable GTK's Vulkan probe and pin the GL renderer for the whole session
  via `~/.config/sway/environment`, removing the per-command
  `GSK_RENDERER=gl` workaround from the screenshot helper.
- [x] Document the session environment and update Sway, Satty, and shared
  project documentation.
