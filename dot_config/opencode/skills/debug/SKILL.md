---
name: debug
description: Systematic debugging workflow. Use when something is failing, crashing, or behaving unexpectedly.
compatibility: opencode
---
## Method
1. Reproduce. Get the exact command, input and error text. If you cannot reproduce it, say so.
2. Read the full error and stack trace. Identify the first frame in the user's code.
3. Form 2-3 hypotheses ranked by likelihood. State what evidence would confirm each.
4. Test the cheapest hypothesis first (logs, a minimal repro, a targeted test). Change one thing at a time.
5. Fix the root cause, not the symptom. Add a regression test when practical.
6. Re-run the original repro and the test suite to confirm.

Report: root cause, the fix, and how it was verified.
