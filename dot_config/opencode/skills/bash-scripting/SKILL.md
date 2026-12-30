---
name: bash-scripting
description: Safe, portable shell script conventions. Use when writing or reviewing bash scripts, dotfile helpers or install scripts.
compatibility: opencode
---
## Conventions
- Start with `#!/usr/bin/env bash` and `set -euo pipefail`.
- Quote every expansion: `"$var"`, `"${arr[@]}"`.
- Use `[[ ... ]]`, `$(...)`, and `local` for function variables.
- Check dependencies up front: `command -v foo >/dev/null || { echo "foo missing" >&2; exit 1; }`.
- Use `mktemp` and a `trap cleanup EXIT` for temp files.
- Print errors to stderr and exit non-zero.
- Make scripts idempotent: safe to run twice. Back up files before overwriting.
- Never `rm -rf` a variable path without checking it is non-empty.
- Run `shellcheck` and `shfmt` when available.
