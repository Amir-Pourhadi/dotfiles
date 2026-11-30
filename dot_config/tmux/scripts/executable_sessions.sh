#!/usr/bin/env bash

# ----- Session Layout -----

set -euo pipefail

CONFIG="$HOME/.config/tmux/sessions.conf"
FALLBACK_ICON=""

# State for the session currently being declared.
current_session=""
session_dir="$HOME"
created_session=0
window_count=0
validate_only=0

declare -A seen_sessions=()
declare -A seen_windows=()

# tmux creates a default session when a server starts with no sessions. Detect
# an existing server first so the first declared session is created directly.
server_running=0
if [[ -n ${TMUX:-} || -S "${TMUX_TMPDIR:-/tmp}/tmux-$(id -u)/default" ]]; then
  server_running=1
fi

reset_state() {
  current_session=""
  session_dir="$HOME"
  created_session=0
  window_count=0
}

expand_path() {
  local path=$1
  path="${path/#\~/$HOME}"
  path="${path/#\$HOME/$HOME}"
  printf '%s\n' "$path"
}

# tmux targets use ':' between session and window names.
valid_name() {
  local name=$1
  [[ -n "$name" && "$name" != *:* ]]
}

session() {
  local name=$1
  local dir=${2:-$HOME}
  local key="session:$name"

  if ! valid_name "$name"; then
    printf 'Invalid session name: %q\n' "$name" >&2
    return 1
  fi
  if [[ -n ${seen_sessions[$key]:-} ]]; then
    printf 'Duplicate session in layout: %s\n' "$name" >&2
    return 1
  fi
  seen_sessions[$key]=1

  current_session=$name
  session_dir=$(expand_path "$dir")
  window_count=0
  created_session=0

  # The validation pass only checks declarations; it never touches tmux.
  if (( validate_only )); then
    return 0
  fi

  if (( server_running )) && tmux has-session -t "$name" 2>/dev/null; then
    return
  fi

  # A missing project directory must not abort the whole restore.
  if [[ ! -d "$session_dir" ]]; then
    printf 'Missing directory for session %s: %s; using %s\n' \
      "$name" "$session_dir" "$HOME" >&2
    session_dir=$HOME
  fi

  tmux new-session -d -s "$name" -c "$session_dir" -n "shell"
  created_session=1
  server_running=1
}

window() {
  local name=$1
  shift

  local icon="" dir=$session_dir run=""
  local option

  for option in "$@"; do
    case $option in
      icon=*) icon=${option#icon=} ;;
      dir=*)  dir=$(expand_path "${option#dir=}") ;;
      run=*)  run=${option#run=} ;;
      *)
        printf 'Unknown window option for %s: %s\n' "$name" "$option" >&2
        return 1
        ;;
    esac
  done

  if ! valid_name "$name"; then
    printf 'Invalid window name: %q\n' "$name" >&2
    return 1
  fi
  if [[ -z "$current_session" ]]; then
    printf 'Window %s declared before any session\n' "$name" >&2
    return 1
  fi

  local key="$current_session:$name"
  if [[ -n ${seen_windows[$key]:-} ]]; then
    printf 'Duplicate window in layout: %s:%s\n' "$current_session" "$name" >&2
    return 1
  fi
  seen_windows[$key]=1

  if (( validate_only )); then
    return 0
  fi

  icon=${icon:-$FALLBACK_ICON}

  local target="$current_session:$name"
  local first_window

  # Existing sessions and windows are left untouched.
  if (( created_session == 0 )) &&
    tmux list-windows -t "$current_session" -F '#{window_name}' 2>/dev/null |
      grep -Fxq -- "$name"; then
    window_count=$((window_count + 1))
    return
  fi

  if [[ ! -d "$dir" ]]; then
    printf 'Missing directory for window %s:%s: %s; using %s\n' \
      "$current_session" "$name" "$dir" "$session_dir" >&2
    dir=$session_dir
  fi

  if (( created_session == 1 && window_count == 0 )); then
    # Reuse the window tmux created with the session.
    first_window=$(tmux list-windows -t "$current_session" -F '#{window_id}' | sed -n '1p')
    tmux rename-window -t "$first_window" "$name"
  else
    tmux new-window -d -t "$current_session" -n "$name" -c "$dir"
  fi

  tmux set-window-option -t "$target" @icon "$icon"

  if [[ -n "$run" ]]; then
    tmux send-keys -t "$target" "$run" Enter
  fi

  window_count=$((window_count + 1))
}

# ----- Entry Point -----

if [[ ! -r "$CONFIG" ]]; then
  printf 'Session layout not found: %s\n' "$CONFIG" >&2
  exit 1
fi

# A broken layout must not leave a partially created session structure.
if ! bash -n "$CONFIG" 2>/dev/null; then
  printf 'Session layout has a syntax error: %s\n' "$CONFIG" >&2
  exit 1
fi

# First pass checks names and duplicates without touching tmux.
validate_only=1
# shellcheck source=/dev/null
source "$CONFIG"
validate_only=0

# Second pass creates only what is missing.
reset_state
seen_sessions=()
seen_windows=()
# shellcheck source=/dev/null
source "$CONFIG"
