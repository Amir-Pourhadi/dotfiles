# keyd

## Overview

System-wide keyboard remapping managed by keyd on Fedora.

## Configuration

- `default.conf`: Main keyd configuration.
- `/etc/keyd/default.conf`: System configuration; install a root-owned copy.

The configuration uses `[ids] *` to apply mappings to recognized keyboards, including the built-in keyboard and external keyboards connected through different interfaces.

## Current mappings

| Key | Behavior |
|---|---|
| Caps Lock | Tap: Escape; hold: Control |
| F + J | Alt + Space |
| D + K | Ctrl + X |

The Caps Lock mapping uses `overloadt(control, esc, 175)`.
The global `overload_tap_timeout` is 250 ms.

## Service integration

- Service: `keyd.service`
- Service manager: systemd
- Service scope: system-wide
- Toggle script: `~/.local/bin/toggle-keyd`
- Toggle script source: `private_dot_local/bin/executable_toggle-keyd`

The toggle script starts or stops the service through sudo and sends a desktop notification.

## Validation and troubleshooting

Validate the configuration:

```bash
sudo keyd check
```

Reload after a configuration change:

```bash
sudo keyd reload
```

Inspect keyboard events:

```bash
sudo keyd monitor
```

Inspect service logs:

```bash
journalctl -u keyd -b --no-pager
```

Emergency panic sequence:

`Backspace + Escape + Enter`

## Maintenance

- Preserve wildcard keyboard matching unless there is a specific reason to restrict devices.
- Update the root-owned system copy after changing the source.
- Validate configuration before reloading the daemon.
- Preserve existing mappings unless changes are explicitly requested.
