# Zsh

## Overview
Modular Zsh configuration for Fedora 45 with Sway. Uses native Zsh configuration and standalone command-line tools rather than a shell framework.

## Structure

```text
~/.zshrc
~/.zprofile
~/.config/zsh/
├── 0_env.zsh
├── 1_tools.zsh
├── 2_history.zsh
└── 3_aliases.zsh
```

Chezmoi source:

```text
dot_zshrc
dot_zprofile
dot_config/zsh/
├── AGENTS.md
├── PROJECT.md
├── 0_env.zsh
├── 1_tools.zsh
├── 2_history.zsh
└── 3_aliases.zsh
```

## Startup
- `.zprofile` starts Sway from the first virtual terminal when no Wayland session is active.
- `.zshrc` sets `ZSH_CONFIG` and loads `*.zsh` modules in filename order.

## Modules

| Module | Responsibility |
|---|---|
| `0_env.zsh` | SSH agent, Proxychains config path, editor, PATH, colors, pager |
| `1_tools.zsh` | Shell options, vi mode, keybindings, completion, prompt, plugins |
| `2_history.zsh` | History storage, deduplication, sharing, safety |
| `3_aliases.zsh` | File navigation, dotfiles, shortcuts |

## Tools and Plugins
- Starship — prompt, with settings managed in `dot_config/starship.toml`.
  Git branch and status counts are shown; diff line counts are omitted to
  keep the prompt responsive in modified repositories.
- Zoxide — directory navigation
- FZF — fuzzy search and widgets
- fzf-tab — fuzzy completion
- zsh-autosuggestions — command suggestions
- zsh-syntax-highlighting — syntax highlighting
- eza — file listing
- bat — completion previews
- aria2 — command-line downloader

## Key Behavior
- Vi editing mode is explicitly enabled.
- ZLE hooks set a blinking block cursor in command mode and a blinking line cursor in insert mode.
- Up/down arrows search history using the current command prefix.
- `p` in vi command mode pastes from the Wayland clipboard.
- FZF provides history, file, and directory widgets.
- History is shared between active shell sessions.
- The `cd` alias uses Zoxide when available; otherwise `cd` is built in.
- `up` runs the usual `sudo dnf upgrade -y --refresh` through `dnfnet`.
  The helper probes Fedora's updates metalink directly and uses Throne's
  local SOCKS5 proxy only if the direct probe fails and the proxy works.
  Throne must be connected for fallback; TUN mode is optional.
  Use `dnfnet` for other DNF commands or `dnfnet --sudo` when they need root.
- Completion caches are versioned by Zsh and checked for unsafe permissions.
- An inherited SSH agent is preserved; the local agent socket is used only as a fallback if it exists.
- PATH entries are unique. Bun's global bin directory (`~/.bun/bin`) comes
  first, followed by Volta and the other user-local directories.

## Dependencies
The configuration expects the listed tools to be installed separately. Optional integrations are guarded where practical so missing executables or plugin files do not prevent the rest of the shell from loading.

## Deployment
Managed by chezmoi. Review the source/target diff before deployment and follow the explicit-approval requirement in the root `AGENTS.md`.
