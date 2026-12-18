# Dotfiles

Personal Linux dotfiles managed with [chezmoi](https://www.chezmoi.io/).

The goal is to maintain a clean, modular, and consistent desktop environment with configurations that are easy to understand, maintain, and reproduce.

## Environment

- **OS:** Fedora Linux
- **Window Manager:** Sway
- **Shell:** Zsh
- **Terminal:** WezTerm
- **Editor:** Neovim
- **Theme:** Catppuccin

## Components

The repository includes configurations for:

- Sway
- Fuzzel
- Dunst
- Wallpaper automation
- WezTerm
- [OpenCode](dot_config/opencode/PROJECT.md) — Vim-style prompt modes and a `Space` shortcut guide
- tmux
- Zsh
- Neovim
- Waybar
- keyd
- GTK
- aria2
- Proxychains-NG
- Graceful power-off
- Other desktop utilities

## Repository Structure

```text
dotfiles/
├── AGENTS.md
├── README.md
├── SETUP.md
├── TODO.md
├── PROJECT.md
├── .chezmoiignore
├── dot_config/
│   ├── sway/
│   ├── fuzzel/
│   ├── dunst/
│   ├── proxychains/
│   └── ...
├── etc/                    # Git-tracked system files; installed manually
├── private_dot_local/
└── ...
```

Configuration files are managed by chezmoi, while documentation and project instructions remain in the repository.

## Usage

The `conf` shell alias provides a convenient shortcut for chezmoi.

```bash
conf status
conf diff
conf add <file>
conf edit <file>
```

For initial setup and first deployment, see [`SETUP.md`](SETUP.md). Routine deployments require reviewing the diff and explicit approval.

From the source repository, run `python3 tools/check.py` to validate the
configuration without applying it.

## Documentation

- `AGENTS.md` — Repository-wide AI instructions.
- `SETUP.md` — Initial setup and first chezmoi deployment.
- `TODO.md` — Project roadmap and pending work.
- `PROJECT.md` — Shared project context and architecture.
