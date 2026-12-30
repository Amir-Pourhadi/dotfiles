# Global rules

## Working style
- Read the relevant files before editing. Never guess at APIs; check the code or use the context7 tool for library docs.
- Make the smallest change that solves the problem. Do not refactor unrelated code.
- Prefer existing project conventions over your own preferences.
- After changes, run the project's formatter, linter and tests when they exist, and report the result honestly.
- If a request is ambiguous and a wrong guess is expensive, ask one short question first.

## Safety
- Never read or print secrets (.env, keys, tokens). Never commit them.
- Ask before destructive commands (rm, git reset --hard, force push, dropping data).
- Do not use sudo or modify system files unless explicitly told to.

## Shell and Linux
- Target is Linux (Fedora). Prefer `rg` over grep and `fd` over find when available.
- Shell scripts: `#!/usr/bin/env bash`, `set -euo pipefail`, quote variables, run shellcheck mentally.

## Output
- Be concise. Lead with the result, then details only if needed.
- Show file paths with line numbers when referencing code.
