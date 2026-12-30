---
name: commit
description: Write conventional commit messages from current changes, grouping related changes (even hunks of one file) into separate commits. Use when asked to commit or write a commit message.
compatibility: opencode
---
## Steps
1. Run `git status`, `git log --oneline -5`, `git diff --staged` and `git diff`. If there are no changes at all, say so.
2. Scan every change for secrets (API keys, tokens, .env values, credentials). If anything looks secret, stop, report it, and suggest dropping it from the group.
3. Group changes by concern at hunk level: hunks of one file may belong to different commits. One coherent change stays one commit.
4. Show the plan: each group with its files, the hunks involved, and a draft message. Ask for approval before touching the index.
5. Stage one group at a time. Start from an empty index when regrouping already-staged work.
   - Whole files: `git add <path>`.
   - Selected hunks: save those hunks from `git diff -- <file>` to a patch file and `git apply --cached` it.
   - Clear the index with `git restore --staged`; never use `git reset`.
   - After each commit, re-run `git diff` before extracting the next group's hunks.
6. Commit each group with its message. Never use `--amend` or `--no-verify` without asking.
7. Confirm with `git log --oneline` covering the new commits.

## Message Format
- `type(scope): summary` — types: feat, fix, docs, refactor, test, chore, perf, build, ci
- scope: the affected component or project directory; omit only when truly cross-cutting
- summary: imperative, lowercase, under 72 chars, no trailing period
- follow the repo's existing style if recent commits deviate
- add a short body only when the why is not obvious, wrapped at 72 chars
