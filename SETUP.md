# Initial Setup

This document covers cloning this repository and performing its first chezmoi deployment. It is not an operating-system installation guide.

## Prerequisites

- Fedora Linux with the required desktop and application packages installed.
- Git.
- chezmoi.

For the Sway session, install Fedora's `sway-systemd`, Waybar, Dunst,
and awww alongside Sway. Install the components you use:

- For Waybar's mode help panel: `python3-gobject` and `gtk-layer-shell`.
- For [Media mode](dot_config/sway/PROJECT.md#media-mode): `playerctl`,
  `pactl`, Fuzzel, and `wl-clipboard`. Circular covers also use
  `python3-gobject` and GdkPixbuf.
- For the keyboard layout and Steam helpers: `jq`; for the PS4 controller:
  `python3-evdev` and `wtype` plus permissions for the controller and `/dev/uinput`.
- For the theme: Inter, [Maple Mono NF v7.9 (hinted)](https://github.com/subframe7536/maple-font/releases/download/v7.9/MapleMono-NF.zip), Papirus-Dark, Bibata Modern Ice,
  and Catppuccin Mocha Mauve GTK. Place the GTK theme in
  `~/.local/share/themes/catppuccin-mocha-mauve-standard+default` so the
  GTK4 links resolve.
- For the terminal: a recent WezTerm nightly build and the Persian and emoji
  fallback fonts listed in the [WezTerm project docs](dot_config/wezterm/PROJECT.md).
- For OpenCode: install it separately. The [OpenCode project docs](dot_config/opencode/PROJECT.md)
  describe the theme, prompt modes, and version-gated TUI plugins.
- For the shell: Starship, Zoxide, FZF, and other optional tools listed in
  [the Zsh project docs](dot_config/zsh/PROJECT.md).
- For ordered desktop startup: NetworkManager, BlueZ, and the installed apps
  listed in [the Sway project docs](dot_config/sway/PROJECT.md#startup-and-desktop-integration).
- For Neovim: Git and the language-tool prerequisites listed in
  [the Neovim project docs](dot_config/nvim/PROJECT.md). Mason installs
  the configured language servers and formatters, including Pyright.

## Clone the Repository

### 1. Clone the repository into the configured source directory:

```bash
git clone https://github.com/Amir-Pourhadi/dotfiles.git ~/dotfiles
```

Ensure `~/.config/chezmoi/chezmoi.toml` configures `~/dotfiles` as chezmoi's `sourceDir`.

### 2. Verify the configured source directory:

```bash
chezmoi source-path
```

Confirm that the output resolves to `~/dotfiles` before proceeding.

## Review Before the First Deployment

Inspect the changes that chezmoi would make to the home directory:

```bash
chezmoi diff
```

Resolve conflicts and protect any existing files that must be preserved before proceeding.

## First Deployment

After reviewing the diff and confirming that the target changes are expected, perform the initial deployment:

```bash
chezmoi apply
```

This applies the repository's managed configuration to the home directory. Do not use `--force` to bypass conflicts without understanding their cause.

### Desktop appearance

The GTK settings files select the theme. To also advertise a dark appearance
to apps that use the desktop portal, set the persistent preference once from
your graphical session:

```bash
gsettings set org.gnome.desktop.interface color-scheme prefer-dark
```

### tmux plugins

Install TPM at `~/.config/tmux/plugins/tpm` if it isn't already installed:

```bash
git clone https://github.com/tmux-plugins/tpm ~/.config/tmux/plugins/tpm
```

In tmux, reload the configuration with `Alt+Space`, then `r`. Press
`Alt+Space`, then `I` (uppercase) to install the plugins. Reload again once
Catppuccin is installed.

The `system:update` window uses `nm-online` from NetworkManager to wait for
connectivity before running `dnfnet`. The same helper is used by `up` in
Zsh. It probes Fedora directly, then falls back to Throne's local SOCKS5
proxy at `127.0.0.1:10808` if needed. TUN mode is optional.
The `dotfiles` and `tunnel` sessions open plain shells in `~/dotfiles` and
`~/Projects/tunnel`, respectively. Missing session directories fall back to the
home directory.

### System-wide keyd configuration

If you use keyd, install the checked configuration as a root-owned file.
This replaces the old symlink on existing setups. Run the commands from the
repository root and reboot or reload keyd to activate future changes:

```bash
keyd check dot_config/keyd/default.conf
sudo install -T -o root -g root -m 0644 dot_config/keyd/default.conf /etc/keyd/default.conf
```

### System-wide shutdown configuration

The graceful power-off chain relies on system-level files that chezmoi does
not deploy. Install them from the repository root:

```bash
sudo install -D -o root -g root -m 0644 etc/systemd/logind.conf.d/powerkey.conf /etc/systemd/logind.conf.d/powerkey.conf
sudo install -D -o root -g root -m 0644 etc/systemd/logind.conf.d/lid.conf /etc/systemd/logind.conf.d/lid.conf
sudo install -D -o root -g root -m 0644 etc/systemd/system/graceful-flush.service /etc/systemd/system/graceful-flush.service
sudo install -D -o root -g root -m 0644 etc/systemd/system.conf.d/shutdown-timeouts.conf /etc/systemd/system.conf.d/shutdown-timeouts.conf
sudo install -D -o root -g root -m 0644 etc/systemd/user.conf.d/shutdown-timeouts.conf /etc/systemd/user.conf.d/shutdown-timeouts.conf
sudo systemctl daemon-reload
sudo systemctl enable --now graceful-flush.service
```

Reboot to apply logind and the stop timeouts. Verify that
`systemctl show -p DefaultTimeoutStopUSec` and
`systemctl --user show -p DefaultTimeoutStopUSec` both report three minutes.
The flush unit runs when it stops during shutdown, before the resolver and
proxy daemon stop. Inspect the last run with
`journalctl -b -1 -u graceful-flush.service` after reboot.

### Proxychains DNS daemon

The daemon unit runs as a fixed user. Edit `User` and `Group` in
`etc/systemd/system/proxychains4-daemon.service` to the deploying account
before installing it, then install and enable it as documented in
`dot_config/proxychains/PROJECT.md`.

### keyd toggle

The toggle script starts and stops keyd through `sudo`. Allow it without a
password prompt:

```bash
printf 'amir ALL=(root) NOPASSWD: /usr/bin/systemctl start keyd, /usr/bin/systemctl stop keyd\n' |
  sudo tee /etc/sudoers.d/keyd >/dev/null
sudo chmod 0440 /etc/sudoers.d/keyd
```

Adjust the username for the deploying account.

### Wallhaven file permissions

Keep the real Wallhaven files private:

```bash
chmod 600 ~/.config/wallhaven/config ~/.config/wallhaven/env
```

### Optional Wallhaven updates

Keep existing `~/.config/wallhaven/config` and `env` files. On a fresh
setup, use the deployed `config.example` and `env.example` as starting points.
Put your API key in the local `config` and proxy address in the local `env`;
keep the real files out of Git and readable only by your user. Install
`curl`, `jq`, `aria2c`, `file`, and awww. The session timer starts
`wallpaper.service` when Sway is running; the same service is used by
the manual wallpaper shortcut.

Formal mode (`$mod+u`, then `f`) starts off on existing and new setups.
Set `FORMAL_CATEGORIES` in your local Wallhaven `config` before enabling
Formal mode. Copy just that array from `config.example` into an existing
`config` to use mountain lakes, misty forests, coastlines, sand dunes, and
minimalist architecture.
The regular `CATEGORIES`, sorting, minimum resolution, and proxy settings
are preserved.

## Verify

Check the resulting chezmoi state:

```bash
chezmoi status
```

Then validate the relevant applications and services using the instructions in their project-specific documentation.

Before applying changes, run `python3 tools/check.py` from the source repository
on Fedora with `luajit`, `bun`, and `jq` installed. It checks script syntax,
Sway/Waybar workspace and mode consistency, Starship, Sway, systemd units and
timeout drop-ins, OpenCode plugin builds and helper tests, and the archive badge icons
passed to Fuzzel without changing the live configuration.
Test login, controller input, and clipboard behavior separately after approved
deployment.

After upgrading OpenCode, run the TUI smoke scenarios before daily use:
`python3 tools/opencode_tui_smoke.py` (plus `guide`, `safety`, and `split`
arguments). They drive an isolated OpenCode 2.6.3 TUI. See the [OpenCode
validation notes](dot_config/opencode/PROJECT.md#validation) for type checking
and other scenarios.

## After Setup

This first-deployment procedure is not the routine maintenance workflow. For later changes:

1. Inspect the source and target files.
2. Review `chezmoi diff`.
3. Validate the affected configuration.
4. Obtain explicit approval before running `chezmoi apply`.

The root `AGENTS.md` defines the repository-wide deployment safety policy.
