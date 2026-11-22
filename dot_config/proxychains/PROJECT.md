# Proxychains-NG

## Overview

Proxychains-NG routes supported application network connections through the local SOCKS5 proxy. DNS requests use the dedicated Proxychains DNS daemon to avoid resolving hostnames directly.

## Files

| File | Responsibility |
|---|---|
| `proxychains.conf` | Chain behavior, DNS resolver, timeouts, and proxy endpoint |
| `../../etc/systemd/system/proxychains4-daemon.service` | System-level DNS daemon unit, tracked by Git and installed manually |

Chezmoi deploys the configuration to `~/.config/proxychains/proxychains.conf`. Zsh sets `PROXYCHAINS_CONF_FILE` to this path.

## Current Configuration

- Chain mode: `dynamic_chain`.
- Proxy: local SOCKS5 at `127.0.0.1:10808` (Throne).
- DNS daemon: `127.0.0.1:1053`.
- Remote DNS subnet: `224`.
- TCP read timeout: 15 seconds.
- TCP connect timeout: 8 seconds.

The package-provided `/etc/proxychains.conf` is left untouched.

## DNS Daemon Service

The daemon runs as the local `amir` user, listens only on loopback, and is managed as a system-level systemd service: `proxychains4-daemon.service`.

Useful commands:

```bash
systemctl status proxychains4-daemon.service
systemctl restart proxychains4-daemon.service
systemctl stop proxychains4-daemon.service
systemctl start proxychains4-daemon.service
```

### Installing Unit Changes

The unit source is tracked at `etc/systemd/system/proxychains4-daemon.service`. It is intentionally excluded from chezmoi because its destination is `/etc/systemd/system/`, outside the configured home directory.

Install changes manually:

```bash
sudo install -o root -g root -m 0644 \
  ~/dotfiles/etc/systemd/system/proxychains4-daemon.service \
  /etc/systemd/system/proxychains4-daemon.service

sudo systemctl daemon-reload
sudo systemctl restart proxychains4-daemon.service
```

Enable the service on first installation if it is not already enabled:

```bash
sudo systemctl enable --now proxychains4-daemon.service
```

Do not run chezmoi as root or change its target directory to manage system-level files.
