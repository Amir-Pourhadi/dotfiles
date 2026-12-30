---
name: chezmoi
description: Chezmoi source-state conventions for this dotfiles repository. Use when adding, moving, renaming or editing managed files, or when mapping a live path under $HOME to its source file.
compatibility: opencode
---
## Golden Rule
- Edit only source files in this repository, never live files under $HOME. Live edits are reverted by the next `chezmoi apply`.
- Deployment needs explicit user approval; never run `chezmoi apply` yourself (see root AGENTS.md). Preview with `chezmoi diff` or the deploy-reviewer subagent.

## Source Naming
| Source | Target effect |
| --- | --- |
| `dot_foo` | `.foo` |
| `private_` prefix | mode 0700 |
| `executable_` prefix | mode 0755 |
| `symlink_` prefix | symbolic link |
| `create_` prefix | created empty if missing |
| `literal_` prefix | name kept exactly, no further prefix processing |
| no prefix | name kept as-is |
| `*.tmpl` | rendered as a template on apply |

- Name new files from the target path: `~/.config/foo/bar` becomes `dot_config/foo/bar`.
- Scripts: `run_` executes on every apply, `run_once_` only once.

## Repo-Specific
- `.chezmoiignore` excludes `**/*.md` from deployment, with deployed exceptions: `.config/opencode/AGENTS.md`, `.config/opencode/agents/*.md`, `.config/opencode/skills/**/*.md` and `.config/opencode/commands/*.md`. OpenCode's global rules, agents, skills and commands in `dot_config/opencode/` are chezmoi-managed: edit them in the repo, never under `~/.config/opencode/`.
- Templates exist in `dot_config/aria2`, `dot_config/dunst` and `dot_config/gtk-4.0`; `*.tmpl` syntax is intentional, not broken config.
- `etc/` and `tools/` are git-tracked but installed manually; chezmoi never deploys them.

## After Editing
- The change is not live until an approved apply; say so explicitly.
- Confirm consistency with `chezmoi diff` on the touched targets.
