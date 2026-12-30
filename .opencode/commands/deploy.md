---
description: Preview and gate a chezmoi deployment via the deploy-reviewer subagent
agent: build
---
Use the deploy-reviewer subagent to review what `chezmoi apply` would change, flag risky targets, and recommend go/no-go with the exact command. Do not apply anything yet. After my explicit approval of the reviewed diff, run that exact command and report the result.
