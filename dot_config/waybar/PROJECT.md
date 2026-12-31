# Waybar

## Overview

A minimal Waybar configuration for Fedora 45 with Sway on Wayland.

Priorities:

- Icon-only workspace navigation.
- A centered active-window title.
- A minimal system tray and 24-hour clock.
- Fixed 28px bar height.
- Preserve the established visual design.

## Architecture

The configuration consists of:

- `config.jsonc`: Bar layout, modules, workspace definitions, and module options.
- `style.css`: Colors, typography, spacing, transitions, and tooltips.
- `mode-help.css`: Shared mode colors and shortcut panel styling.
- `~/.local/bin/waybar-sway-mode`: Reads Sway binding modes and displays shortcut help.
- `~/.local/bin/waybar-clock`: Cycles the clock through time and both calendar dates.

## Layout

The bar is positioned at the top of the screen.

| Position | Modules |
|---|---|
| Left | `custom/sway-mode`, `sway/workspaces` |
| Center | `sway/window` |
| Right | `tray`, `clock` |

The flat 28px bar spans the full screen width with no outer margins.

## Workspaces

Waybar keeps workspaces 1–5 and `7: Tools` visible. `6: Games` and
`8: Scratch` keep their icon mappings and appear when they contain a window
or are focused.

Workspace labels and Nerd Font icons are explicitly mapped in `config.jsonc`.

Mouse-wheel workspace switching is disabled with `disable-scroll`.

Workspace colors are individually defined in CSS and must be preserved unless a visual redesign is explicitly requested.

## Modules

### sway/workspaces

- Persistent workspace buttons for workspaces 1–5 and 7.
- Icon-only format.
- Equal-width icon slots with a 30px pitch.
- Explicit workspace-to-icon mappings.
- Mouse-wheel switching disabled.

### sway/window

- Maximum title length: 120 characters.
- Does not separate outputs.
- Empty text when no window title is available.

### tray

- Icon size: 18px. CSS scales the last two slots, where the configured tray order
  places Bluetooth and NetworkManager. If either applet is absent, another icon
  may occupy a scaled slot.
- All tray slots are 22px wide with 10px between them, for a slightly wider 32px pitch.
- Keep a 12px gap between the last tray slot and the clock chevron.

### custom/clock

- Defaults to 24-hour time with seconds (`HH:MM:SS`), refreshed once per second.
- Left-click cycles time → Gregorian date (`Sun 13 Dec`) → Shamsi date
  (for example, `یک‌شنبه ۲۲ آذر`) → time; the clock keeps the default cursor.
- After 30 seconds without a click, returns to time; each click restarts the timer.
- The clock width follows its current text; temporary date modes may shift the tray.
- The left-pointing chevron (`separator-clock.svg`) has a 12px gap on both sides.

### custom/sway-mode

Shows the blue Fedora “f” (`fedora-mark.svg`) at idle and replaces it with the
active mode's icon.
Mode names are not displayed. The icon sits directly on the bar, followed by
a right-pointing chevron (`separator.svg`), with a 10px gap on each side.
The badge has a fixed width so switching modes does not move the workspace
buttons. After two seconds, a separate click-through box appears below the bar
with the shortcut rows.
The box sits 8 px from the left edge and 8 px below the bar.
The icon and panel use Catppuccin Mocha, with a distinct accent for each mode.
When Sway leaves or switches modes, the box closes before the icon updates.
Escape still exits the mode, but it is omitted from the shortcut list.
Shortcut rows come from a static table in the helper, using `␣` for Space, the
uppercase letter for a Shift binding, and `^` for Ctrl. The Media mode uses a
music note icon and a teal accent. The Shot mode uses a camera icon and a red
accent.

### Mode help table

The helper's `HELP` dictionary lists the shortcuts shown in each popup. The
Space binding for Terminal is intentionally omitted.

| Mode | Shortcuts |
| --- | --- |
| Go | w, t, a, f, m, g, o, s (workspaces) |
| Open | w, t, a, f, m, g, o (launchers) |
| Move | w, t, a, f, m, g, o, s (workspaces) |
| Window | w, f, s, p, e, t, k |
| Utils | n, f, s, k |
| Run | ␣, c, f, g, v, w, e, n, o, s |
| Media | ␣, p, P, L, H, x, h, l, i, o, s, c, m |
| Shot | a, A, ^a, f, F, ^f, w, W, ^w |

When adding or deleting a Sway mode, update this section and the helper's
`HELP` dictionary together. `tools/check.py` checks the mode names and the
displayed key sequences against the Sway bindings.

## Appearance

The current CSS defines:

- Translucent black bar background.
- Individual colors for focused workspaces.
- Maple Mono NF for workspace icons, mode, and clock.
- Matching 18px sizes for workspace glyphs, mode icons, and tray icons.
- Inter with Vazir Matn fallback for window titles.
- Existing tooltip styling and workspace transitions.

The current visual design is intentional. Do not replace colors or adjust typography and dimensions without discussing the changes first.

## Dependencies

- Waybar
- Sway
- Python 3 for the clock helper; `python3-gobject` and `gtk-layer-shell` for mode help
- GNU coreutils `date` and the generated `fa_IR` locale for Shamsi dates
- Maple Mono NF
- Inter
- Nerd Font glyph support

Tray icons are supplied by applications and desktop applets, including NetworkManager and Blueman.

## Integration

Fedora's packaged `waybar.service` is started by `sway-session.target`. Reload
the configuration through its systemd unit:

    systemctl --user reload waybar.service

## Validation

Before deployment:

1. Validate `config.jsonc` with `jq empty`.
2. Compare source and live configuration files.
3. Reload Waybar with `systemctl --user reload waybar.service`.
4. Inspect Waybar logs for configuration errors.
5. Confirm the configured bar dimensions.
6. Verify workspace icons, colors, modules, and tray behavior.

Review the chezmoi source/target diff before deployment. Follow the explicit-approval requirement in the root `AGENTS.md`.
