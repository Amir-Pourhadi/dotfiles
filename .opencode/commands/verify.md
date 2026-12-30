---
description: Run repo syntax and lint checks via the config-verifier subagent
agent: build
---
Use the config-verifier subagent to run every syntax and lint check on this repository (shellcheck, bash/zsh -n, sway -C, JSON validation). Summarize failures with file:line, then propose fixes for the clearly correct ones after asking me.
