# Fuzzel — Project Context

Technical reference for the Fuzzel launcher configuration on this system.

## 1. Overview

Fuzzel is the primary application launcher and command interface for the Fedora 45 Sway desktop.

- **Version:** 1.15.0
- **Configuration:** `~/.config/fuzzel/fuzzel.ini`
- **Scripts:** `~/.config/fuzzel/scripts/`
- **Terminal:** WezTerm
- **Font:** Inter, 13px
- **Theme:** Catppuccin-inspired

Fuzzel replaces Walker as the primary launcher.

## 2. Configuration

The main configuration defines:

- Top-anchored launcher with a 150px vertical margin.
- FZF matching mode and match counter.
- Ten visible entries.
- `wezterm start --` as the command for desktop entries that require a terminal.
- Overlay layer.
- Catppuccin-inspired colors.
- Custom keyboard bindings for navigation and script actions.

Validate configuration changes with:

```bash
fuzzel --check-config
```

## 3. Launcher Scripts

All launcher entry points are located in `scripts/`.

| Script    | Responsibility                                                                                  |
| --------- | ----------------------------------------------------------------------------------------------- |
| `apps`    | Application launcher. Lists all visible desktop entries except games and Steam.                 |
| `calc`    | Evaluate expressions with Qalculate and keep a temporary result history.                        |
| `clip`    | Browse, copy, and delete clipboard history through cliphist.                                    |
| `emoji`   | Search Unicode emoji and custom symbols, then insert selections.                                |
| `files`   | Search XDG user folders and `~/Projects`, then open files, reveal their folders, or copy paths. |
| `games`   | Game launcher. Lists games and Steam from the same catalog as `apps`.                           |
| `notif`   | Browse and manage archived Dunst notifications.                                                 |
| `opencode` | List all open OpenCode tabs grouped by tmux session, then focus the selected tab.                  |
| `shots`   | Browse screenshots in `~/Pictures/Shots`; annotate, delete, or copy the full path.                 |
| `windows` | Search open Sway windows and focus the selected window.                                         |

`apps` and `games` share one catalog implementation. `apps --games` is the mode
used by `games`; `apps --dump` prints the catalog as `id<TAB>name<TAB>icon`
without opening a UI, for verification. Both use Fuzzel's dmenu mode with
`\0icon\x1f` entries so app icons match the regular launcher, and launch
selections with `gtk-launch`. Both inherit the default prompt from `fuzzel.ini`;
only `games` overrides it with a controller glyph. Steam is classified as a game
and is therefore absent from `apps`.

Additional data:

- `symbols.txt`: Custom symbols available in the emoji picker.

Run `~/.config/fuzzel/scripts/files --all` to search from the home directory
without honoring ignore files. Both modes exclude `node_modules`,
`__pycache__`, `.venv`, hidden files, and symlink targets.
The file search's clipboard confirmation and warning use the shared desktop
notification icons in `~/.config/icons/`.

## 4. Sway Integration

Fuzzel is integrated into the Sway Run mode.

The launcher scripts are referenced through:

```ini
set $fz ~/.config/fuzzel/scripts
```

Current Run-mode shortcuts:

| Key     | Action                                   |
| ------- | ---------------------------------------- |
| `space` | Application launcher (no games or Steam) |
| `c`     | Calculator                               |
| `f`     | Files                                    |
| `g`     | Games                                    |
| `v`     | Clipboard history                        |
| `w`     | Window switching                         |
| `e`     | Emoji picker                             |
| `n`     | Notification history                     |
| `o`     | OpenCode sessions                        |

The main launcher is available through `$mod+space`; the game launcher is
`$mod+space` then `g`.

The actual Sway configuration is maintained separately in the Sway project.

## 5. Dependencies

Commands used by the launcher scripts:

| Command        | Used by                                             |
| -------------- | --------------------------------------------------- |
| `fuzzel`       | All interactive launcher menus                      |
| `gtk-launch`   | Launching desktop entries from `apps` and `games`   |
| `qalc`         | Calculator                                          |
| `cliphist`     | Clipboard history                                   |
| `wl-copy`      | Clipboard operations                                |
| `wtype`        | Emoji insertion                                     |
| `fd`           | File search                                         |
| `xdg-user-dir` | Resolve the configured home folders for file search |
| `thunar`       | File manager integration                            |
| `jq`           | JSON processing                                     |
| `swaymsg`      | Window switching                                    |
| `notify-send`  | User feedback                                       |
| `satty`        | Annotating screenshots from `shots`, via the screenshot helper |
| `xdg-open`     | Opening URLs and files                              |
| `wezterm`      | Terminal integration                                |
| `setsid`       | Detached application launching                      |

Other utilities used include Bash, Python 3, `awk`, and `sed`.

Verify command availability before assuming a dependency is installed.

## 6. Notification History

The notification history feature connects Fuzzel with Dunst.

Its architecture has three parts:

- **Dunst archive:** `~/.local/bin/dunst-archive` captures incoming notifications.
- **SQLite database:** `~/.local/share/dunst/notifications.db` stores archived notifications.
- **Fuzzel interface:** `scripts/notif` provides searchable notification history and actions.

Database operations are handled by:

```text
~/.local/bin/notif-db
```

The helper supports listing, deleting individual records, and clearing the archive.

While a popup is visible, **Live notification actions** opens Dunst's own
action and link picker for all displayed popups. Dunst discards application
buttons when their popups close.

Archived OpenCode entries from before OpenCode was excluded from the
archive also offer **Focus OpenCode** in their archive details. New
OpenCode popups are not archived.
It uses the archived session ID to find the running terminal even after the
popup closes. Other archived entries keep **Open / focus**.

The separate `opencode` script lists all open tabs grouped by tmux session,
with tabs needing a response first. Each row shows the OpenCode icon with a
small status badge: green check for a ready response, red cross for a
failure, yellow marks for pending input, and a blue dot for unread activity.
The notification history uses the same composite icons for archived OpenCode
entries, including older entries that stored only the status text, until
they age out of the archive.
Select a tab to focus it and its terminal. The menu reads the
running TUI rather than the notification archive.

The archive is limited to 2,000 records. Volume and brightness OSD notifications are excluded.

The notification database helper is managed separately from the Fuzzel configuration.

## 7. Screenshot History

The `shots` entry lists the PNG files in `~/Pictures/Shots` newest first, with
each file shown as its own thumbnail icon. Enter annotates the shot in Satty
through `~/.local/bin/screenshot`, Ctrl+C copies the full path including the
filename, Ctrl+Enter deletes the selected shot after confirmation, and
Alt+Enter deletes all shots after confirmation. The list reads the folder
directly, so copied or discarded captures never appear here.

## 8. Development Notes

- Launcher scripts are independently executable.
- Bash is the entry point for launcher interactions.
- Python's standard library handles SQLite operations.
- The SQLite command-line utility is not installed.
- Fuzzel's `--dmenu` interface is used for interactive selections.
- Custom keybindings use Fuzzel's exit codes for alternate actions.

Preserve existing behavior unless a change is intentional.

## 9. Documentation

- Root `AGENTS.md`: Repository-wide instructions.
- Root `PROJECT.md`: Shared system and repository context.
- This file: Fuzzel-specific technical context.
- This directory's `AGENTS.md`: Fuzzel-specific development rules.
