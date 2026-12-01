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
- [x] Ghostty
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
  the label after two seconds and keep it visible until the mode changes.
  Keep the help in sync with the Sway bindings.
- [x] Fix Ghostty's `<=>` alignment without disabling ligatures. The hinted
  Maple Mono NF v7.9 build passed the live comparison at 16.85 pt.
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
