# Satty

## Overview

Satty is the screenshot annotation editor on Wayland. It does not capture the
screen itself; `~/.local/bin/screenshot` feeds it images captured with
grimshot (grim + slurp).

## Configuration

- `config.toml`: User configuration at `~/.config/satty/config.toml`.
- Package: `satty` from the Terra repository.

## Behavior

- Opens fullscreen with the arrow tool and Inter as the annotation font.
- Enter copies the edited image to the clipboard, saves it to the output file,
  and exits.
- Ctrl+S opens the save-as dialog to save anywhere with a custom name.
- Ctrl+Shift+S saves in place to the file passed with `--output-filename`.
- Escape discards without saving.
- GTK4 uses the GL renderer through the Sway session environment; the
  screenshot helper does not override the renderer. See
  [Sway's startup notes](../sway/PROJECT.md#startup-and-desktop-integration).

Satty's own notifications are disabled: the screenshot script owns the
save/copy popups, and screenshot notifications are excluded from the Dunst
archive.

## Integration

| Entry point | How Satty is opened |
| --- | --- |
| Screenshot notification | Clicking **Annotate** opens the just-saved shot. |
| Shot mode `Shift+a/f/w` | Captures to a temporary file and opens it. |
| Fuzzel `shots` (`Super+Space`, then `s`) | Opens a saved shot from `~/Pictures/Shots`. |

## Validation

```bash
satty --help
```
