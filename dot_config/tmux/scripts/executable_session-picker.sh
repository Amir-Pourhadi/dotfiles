#!/usr/bin/env bash

# ----- Session Picker -----

set -euo pipefail

# Runs in a temporary tmux window so fzf has a TTY and switch-client has a
# client context. The window removes itself on exit, including a cancelled
# picker. The name guard keeps a manually invoked script from killing a window.

picker_window=$(tmux display-message -p '#{window_id}')
picker_name=$(tmux display-message -p '#{window_name}')

cleanup() {
  [[ "$picker_name" == "session-picker" ]] || return 0
  tmux kill-window -t "$picker_window" 2>/dev/null || true
}
trap cleanup EXIT

target=$(tmux list-sessions -F '#{session_name}' | fzf --reverse --prompt='session> ') || exit 0

if [[ -n "$target" ]]; then
  tmux switch-client -t "$target"
fi
