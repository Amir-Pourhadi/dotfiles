# Sway Project

## Overview

Modular Sway configuration for Fedora 45. The setup uses keyboard-driven workflows, Fuzzel for launching applications and scripts, Dunst for notifications, and Catppuccin Mocha for visual consistency.

## Configuration Structure

```text
sway/
├── AGENTS.md
├── PROJECT.md
├── config
├── environment
└── config.d/
    ├── 00-vars.conf
    ├── 01-catppuccin-vars.conf
    ├── 10-input.conf
    ├── 20-output.conf
    ├── 30-systemd-env.conf
    ├── 31-autostart.conf
    ├── 40-workspaces.conf
    ├── 50-rules.conf
    ├── 60-bindings.conf
    ├── 61-bindings-volume.conf
    ├── 62-bindings-brightness.conf
    ├── 63-bindings-media.conf
    ├── 64-bindings-screenshot.conf
    ├── 70-modes.conf
    └── 80-appearance.conf
```

The main `config` includes every `.conf` file in `config.d/`.

### Module Responsibilities

| Module                   | Responsibility                              |
| ------------------------ | ------------------------------------------- |
| `00-vars`                | Shared variables and application commands   |
| `01-catppuccin-vars`     | Catppuccin color definitions                |
| `10-input`               | Keyboard layout and input settings          |
| `20-output`              | Display and cursor settings                 |
| `30-systemd-env`         | Load Fedora's systemd session hook          |
| `31-autostart`           | Desktop startup commands                    |
| `40-workspaces`          | Workspace names and assignments             |
| `50-rules`               | Application and window rules                |
| `60-bindings`            | Core keyboard shortcuts                     |
| `61-bindings-volume`     | Audio controls                              |
| `62-bindings-brightness` | Display brightness controls                 |
| `63-bindings-media`      | Media playback controls                     |
| `64-bindings-screenshot` | Screenshot shortcuts                        |
| `70-modes`               | Custom keyboard modes                       |
| `80-appearance`          | Gaps, fonts, borders, and window appearance |

## Workspaces

Eight workspaces are configured:

1. Web
2. Terminal
3. Files
4. Chat
5. Media
6. Games
7. Tools
8. Scratch

Application assignments are maintained in `50-rules.conf`. The TeamSpeak 3
main window opens on Chat with a tiled width of 604 px.
Thunar always opens on Files. On the 1920-pixel internal display, the tiled
Steam Friends List and KeePassXC are restored to their previous widths
of 732 px and 587 px, respectively.

Sway starts on `2: Terminal` using the output assignment in `40-workspaces.conf`.
See [Waybar's workspace settings](../waybar/PROJECT.md#workspaces) for which
workspaces stay visible. `$mod+Tab` switches between the current and most
recently focused workspace via `workspace back_and_forth`.

The PS4 controller's Start + R2 shortcut and the Steam game workspace service
both target `8: Scratch`. Their scripts are managed in `private_dot_local/bin/`;
the game service can override the destination with `GAME_WS_NAME`.

## Keyboard Workflow

The configuration uses `$mod` as its primary modifier and Vim-style `h/j/k/l` navigation.

Alt+Shift switches between `us` and the custom `fawin` layout in
`dot_config/xkb/symbols/fawin`. The `app-layout` service remembers the last
layout used in each app for the duration of the Sway session.

The global volume keys call `~/.local/bin/volume-osd` to adjust the default
output in 5-point steps (0–100%) or toggle mute. The notification progress bar
shows the current volume, with separate icons for up and down; the muted
speaker takes precedence while the output is muted.

Custom modes are defined in `70-modes.conf`, including:

- Go
- Open
- Move
- Window
- Utils
- Run
- Media
- Shot

The Run mode integrates with Fuzzel and its scripts, including the game launcher
on `g`.

### Media Mode

Media mode opens on `$mod+p`. `space` toggles play/pause on the auto-discovered
player: a playing player is paused, otherwise the most recently controlled
player (or a paused player) is resumed. `p` and `Shift+p` open a Fuzzel picker
to play or pause a specific player. A green play icon, yellow pause icon, or
red stop icon shows each player's current state. All Media pickers sort by app
name and use `App · Song — Artist` when track details are available.

| Key | Action |
| --- | --- |
| `Shift+l` / `Shift+h` | Next / previous track |
| `x` | Stop |
| `h` / `l` | Seek backward / forward 10 seconds |
| `i` | Show track details |
| `o` / `s` | Cycle loop mode / toggle shuffle |
| `c` | Copy the track link, when available |
| `m` | Pick an app to mute or unmute |
| `Escape` | Exit |

`media-control` remembers the last controlled player in
`$XDG_RUNTIME_DIR/sway-media-last`. When several players are playing or paused,
it favors mpv, then Firefox, Chrome, or Chromium, then Telegram, then
other players. Seeking requires MPRIS `CanSeek` and a positive track length.
Global media playback bindings still call `playerctl` directly.

Track notifications show the song in the title and any distinct artist and
album names in the body. The helper waits up to two seconds for usable cover
art, then shows the shared music icon. Circular covers are cached per track
for the login session.
The watcher caches late artwork silently for the next play. It polls titles
and artists, ignores changes to duration alone, and deduplicates automatic and
skip notifications per player. When a playing or paused player hides its
metadata, both pickers can label the cached title and artist as “last seen.”
If there is no title when `i` is pressed, the notification uses the app name.
Media actions and picker states use the
[shared Catppuccin icons](../../PROJECT.md#desktop-notification-icons).

`m` opens a Fuzzel picker to mute or unmute an app. It lists open playback
streams from `pactl`, so games and other apps appear even without MPRIS or music
playing. If app metadata is missing, the picker uses the audio node's name or
description when available. It shows a green speaker when any stream is
unmuted and a red crossed-out speaker when all streams are muted. Selecting an
app toggles all its current streams. The picker adds the track title and artist
when it can match the app to a media player. Apps without an open audio stream
won't appear. Mute confirmations use the same speaker icons as the picker.

### Open Mode

Open mode uses the same keys as Go for workspace-targeted apps: `w` web,
`t` terminal, `a` chat, `f` files, `m` media, `g` game, and `o` tools. Those
commands live in `00-vars.conf`. Telegram and Throne use their installed binary
paths because neither is on `PATH`. In Go, Move, and Open modes, `space` is a
second binding for Terminal beside `t`.

Window mode's `p` parks the focused window in Sway's scratchpad. `$mod+minus`
restores the most recent parked window as a floating window on the current
workspace; repeated presses cycle through them.

### Screenshots

The Keychron screenshot key sends `$print` (`$mod+Shift+4`), defined in
`00-vars.conf`. All screenshot flows run through `~/.local/bin/screenshot`
(source: `private_dot_local/bin/executable_screenshot`), which captures with
grimshot (grim + slurp) and opens Satty for annotation.

| Keys | Action |
| --- | --- |
| `$print` | Select an area, save it, and notify with an Annotate action |
| `Ctrl+$print` | Save the focused output and notify |
| `$mod+s`, then `a` / `f` / `w` | Shot mode: save area / screen / window |
| `$mod+s`, then `Shift+a` / `Shift+f` / `Shift+w` | Capture and annotate in Satty immediately |
| `$mod+s`, then `Ctrl+a` / `Ctrl+f` / `Ctrl+w` | Copy area / screen / window to the clipboard |

Saved shots go to `~/Pictures/Shots` with `YYYY-MM-DD_HH-MM-SS.png` names.
Clicking the notification's Annotate action (or opening the shot later from
the Fuzzel `shots` entry in Run mode) launches Satty fullscreen on the file:
Ctrl+S saves anywhere with a custom name, Ctrl+Shift+S overwrites it in place,
and Enter copies the edited image to the clipboard and saves it. The active
window is captured through Shot mode (`w`, `Shift+w`, `Ctrl+w`). Screenshot
notifications use the `screenshot` app name and are excluded from the Dunst
archive. Area captures
include the cursor; cancelling the selection exits silently. Area selection
stays live because `wayfreeze` (grimshot's `--freeze` helper) is not packaged
on Fedora. GTK4 apps such as Satty use the GL renderer through the session
environment described in [Startup and Desktop Integration](#startup-and-desktop-integration).
Only one capture runs at a time: the helper holds a
runtime lock during slurp/capture, so repeated presses are ignored until the
active selection finishes or is cancelled.

## Startup and Desktop Integration

`environment` (deployed to `~/.config/sway/environment`) sets
`GDK_DISABLE=vulkan` and `GSK_RENDERER=gl`. Fedora's `/usr/bin/start-sway`
sources it before starting Sway, so GTK4 apps default to the GL renderer and
skip GTK's Vulkan probe entirely; the Haswell hasvk driver is incomplete
upstream and otherwise logs warnings on every GTK4 window. These variables are
read only by GTK, so Wayland, PRIME/NVIDIA offload, and other Vulkan apps are
unaffected. Systemd user units do not inherit this file.

`30-systemd-env.conf` runs the session helper supplied by Fedora's `sway-systemd`
package. The hook imports the Wayland and Sway environment into systemd and
D-Bus before starting `sway-session.target`, and stops the target when Sway exits.
The target drop-in in `dot_config/systemd/user/` starts Dunst, Waybar, awww,
the wallpaper timer, the PS4 controller daemon, `app-layout.service`,
`media-track-watch.service`, `game-workspace.service`,
`desktop-startup.service`, and `tmux-sessions.service`.
The game service logs at info level and leaves games' fullscreen state
unchanged.

The desktop startup service waits up to 15 seconds for a NetworkManager
connection. It starts Throne first, then waits
up to 40 seconds for Firefox's system SOCKS5 proxy at `127.0.0.1:10808` to
return HTTP 200 from `https://www.youtube.com` — a site unreachable directly
here. If that check fails or any app cannot launch or show a window, startup
shows a normal-urgency warning but still launches the app and continues; no
failure leaves later apps unstarted. It then launches WezTerm, Telegram,
and KeePassXC in the background without waiting for their windows, skipping
any that already have one. WezTerm attaches to `system` through its own
configuration. A final
normal notification with a computer icon says the workspace is ready.

When migrating from the old setup, run
`systemctl --user disable ps4-controller.service wallpaper.timer` before
deploying to remove the old `default.target` and `timers.target` links. Reboot
after deploying so the old session target is no longer active when Fedora's
helper starts.

`31-autostart.conf` handles desktop startup, including:

- NetworkManager applet
- Blueman applet
- Clipboard history collection

GTK theme files are managed separately. The desktop-wide dark preference is
saved once per user as described in `SETUP.md`.

The PolicyKit agent is not explicitly started by this configuration.

awww restores its last wallpaper at login. The Utils-mode `n` binding and
the session timer start the same `wallpaper.service`, so updates cannot overlap.
The service uses the local Wallhaven settings described in `SETUP.md`.
In Utils mode (`$mod+u`), `f` toggles Formal wallpapers and `s` toggles NSFW.
Formal mode turns NSFW off and prevents `s` from re-enabling it until you leave
Formal mode. Leaving Formal mode returns to the regular wallpaper categories.
When entering Formal mode or turning off NSFW, the previous wallpaper is
replaced with black until a matching image is downloaded.

## Graceful Shutdown

The power key runs `~/.local/bin/graceful-poweroff` in the default Sway
binding mode. It shows a three-second,
normal-urgency countdown. A second press before the deadline closes the
countdown and shows a short cancellation confirmation. The countdown,
cancellation and abort notifications use shutdown, stop and error icons. At
the deadline the script closes the notification explicitly so Dunst's hover
pause cannot hold it on screen.

The sequence stops desktop autostart, detaches tmux clients without
persisting tmux state, closes Steam and the configured desktop apps in
order, then stops the wallpaper units, controller, game workspace, layout
helper, awww, Syncthing, and Waybar. Dunst and the user bus stay available
to report a failure. A required stop failure aborts the power-off request;
steps already completed stay stopped. Use
`journalctl -t graceful-poweroff -b` to see the failed step or `-b -1` to
review the last boot. Logind is configured to handle a long press as the
fallback.

The privileged parts of the chain are system-level files under `etc/systemd/`
(logind overrides, a pre-shutdown DNS and proxy flush unit, and stop-timeout
drop-ins). They are installed manually as described in `SETUP.md`.

## External Dependencies

The configuration relies on:

- Sway
- Fedora's `sway-systemd` package
- Fuzzel
- Dunst
- Waybar
- WezTerm
- Thunar
- NetworkManager applet
- Blueman
- awww
- wl-clipboard
- cliphist
- playerctl
- Python 3 with `python3-gobject` and GdkPixbuf for circular cover art
- pactl
- brightnessctl
- grimshot
- satty
- notify-send
- systemd user services

Some commands are provided by Fedora packages or other desktop components. Verify actual package ownership before changing dependencies.

## Validation

Validate the source configuration and integration with:

```bash
python3 tools/check.py
```

Review startup behavior and relevant systemd services after intentional changes.

Do not deploy changes automatically through chezmoi.
