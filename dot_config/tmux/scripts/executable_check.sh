#!/usr/bin/env bash

# ----- tmux Configuration Check -----

set -euo pipefail

REAL_HOME=$HOME
LIVE=0
CONFIG_ARG=""
for arg in "$@"; do
  case $arg in
    --live) LIVE=1 ;;
    *) CONFIG_ARG=$arg ;;
  esac
done
CONFIG_DIR=$(realpath "${CONFIG_ARG:-$REAL_HOME/.config/tmux}")
STAGING_HOME=$(dirname "$(dirname "$CONFIG_DIR")")
SOCKET_DIR=$(mktemp -d)
FAILED=0

cleanup() {
  # A live check must never kill the user's running tmux server.
  if (( ! LIVE )); then
    tmux kill-server 2>/dev/null || true
  fi
  rm -rf "$SOCKET_DIR"
}
trap cleanup EXIT

check() {
  local label=$1
  shift
  if "$@"; then
    printf 'ok   %s\n' "$label"
  else
    printf 'FAIL %s\n' "$label" >&2
    FAILED=1
  fi
}

syntax_ok() {
  local file
  for file in "$@"; do
    bash -n "$file"
  done
}

layout_snapshot() {
  tmux list-sessions -F '#{session_name}'
  tmux list-windows -a -F '#{session_name}:#{window_name}'
}

# The live doctor sources the layout locally, so these callbacks only collect
# declarations and never touch tmux.
declare -a live_sessions=()
declare -A live_windows=()
live_session=""

session() {
  live_sessions+=("$1")
  live_session=$1
}

window() {
  local name=$1 icon="" option
  shift
  for option in "$@"; do
    case $option in
      icon=*) icon=${option#icon=} ;;
    esac
  done
  live_windows["$live_session:$name"]=$icon
}

# ICONS.md is repository-only, so validation looks in the config directory
# first and then at the repository source. A missing catalog is skipped.
icons_ok() {
  local catalog="" candidate
  for candidate in "$CONFIG_DIR/ICONS.md" "$REAL_HOME/dotfiles/dot_config/tmux/ICONS.md"; do
    if [[ -r "$candidate" ]]; then
      catalog=$candidate
      break
    fi
  done

  if [[ -z "$catalog" ]]; then
    printf 'skip icon validation (ICONS.md not found)\n'
    return 0
  fi

  local -A valid=()
  local line glyph
  while IFS= read -r line; do
    glyph=${line#| }
    glyph=${glyph%%[[:space:]]*}
    [[ -n "$glyph" ]] && valid["$glyph"]=1
  done < <(grep -E '^\| [^[:space:]]+[[:space:]]+\| `' "$catalog")

  local failed=0
  while IFS= read -r glyph; do
    [[ -n "$glyph" ]] || continue
    if [[ -z ${valid[$glyph]:-} ]]; then
      printf 'FAIL icon not in ICONS.md: %s\n' "$glyph" >&2
      failed=1
    fi
  done < <(grep -vE '^[[:space:]]*#' "$CONFIG_DIR/sessions.conf" |
    grep -oE 'icon="[^"]+"' | sed 's/^icon="//; s/"$//')

  if (( failed )); then
    return 1
  fi
  printf 'ok   declared icons are in ICONS.md\n'
}

# Compare the running server against the declarations. Windows are checked by
# ID so duplicate names are reported instead of confusing tmux name targeting.
live_doctor() {
  local failed=0 name key expected session_name window_name window_id actual count
  local fmt="#{window_id}"$'\t'"#{window_name}"$'\t'"#{@icon}"
  local -A seen=() matched=()

  for name in "${live_sessions[@]}"; do
    if tmux has-session -t "$name" 2>/dev/null; then
      printf 'ok   session exists: %s\n' "$name"
    else
      printf 'FAIL session missing: %s\n' "$name" >&2
      failed=1
    fi
  done

  for session_name in "${live_sessions[@]}"; do
    tmux has-session -t "$session_name" 2>/dev/null || continue
    seen=()
    matched=()

    while IFS=$'\t' read -r window_id window_name actual; do
      key="$session_name:$window_name"
      if [[ -z ${live_windows[$key]+x} ]]; then
        printf 'note extra window (not in layout): %s\n' "$key"
        continue
      fi
      expected=${live_windows[$key]}
      [[ -n "$expected" ]] || expected=""
      [[ "$actual" == "$expected" ]] && matched["$key"]=1
      seen["$key"]=$(( ${seen[$key]:-0} + 1 ))
    done < <(tmux list-windows -t "$session_name" -F "$fmt")

    for key in "${!live_windows[@]}"; do
      [[ "${key%%:*}" == "$session_name" ]] || continue
      count=${seen[$key]:-0}
      if (( count == 0 )); then
        printf 'FAIL window missing: %s\n' "$key" >&2
        failed=1
      elif [[ -z ${matched[$key]:-} ]]; then
        printf 'FAIL icon mismatch: %s (no window has the declared icon)\n' "$key" >&2
        failed=1
      else
        printf 'ok   icon matches: %s\n' "$key"
      fi
      if (( count > 1 )); then
        printf 'note duplicate window: %s (%d windows)\n' "$key" "$count"
      fi
    done
  done

  return $failed
}

echo "Checking $CONFIG_DIR"
if (( LIVE )); then
  echo "Mode: live (the running tmux server is left untouched)"
else
  echo "Mode: isolated test server"
fi

# ----- Files and Syntax -----

check "required files" test -r "$CONFIG_DIR/tmux.conf" \
  -a -r "$CONFIG_DIR/sessions.conf" \
  -a -d "$CONFIG_DIR/config.d" \
  -a -d "$CONFIG_DIR/scripts"

# tmux.conf uses tmux brace syntax, so bash -n cannot parse it; the isolated
# server load below is its syntax check.
check "shell syntax" syntax_ok \
  "$CONFIG_DIR"/config.d/*.conf \
  "$CONFIG_DIR"/sessions.conf \
  "$CONFIG_DIR"/scripts/*.sh

icons_ok || FAILED=1

if (( LIVE )); then
  # shellcheck source=/dev/null
  source "$CONFIG_DIR/sessions.conf"
fi

# ----- Server Checks -----

if (( LIVE )); then
  if ! tmux has-session 2>/dev/null; then
    printf 'FAIL no live tmux server found\n' >&2
    FAILED=1
  elif ! live_doctor; then
    FAILED=1
  fi
else
  unset TMUX
  export HOME="$STAGING_HOME" TMUX_TMPDIR="$SOCKET_DIR"

  check "config loads" tmux -f "$CONFIG_DIR/tmux.conf" new-session -d -s check

  # sessions.sh relies on tmux; only run it when the server is up.
  if tmux has-session -t check 2>/dev/null; then
    RESTORES_OK=0
    if "$CONFIG_DIR/scripts/sessions.sh"; then
      printf 'ok   first layout restore\n'
      FIRST=$(layout_snapshot)
      if "$CONFIG_DIR/scripts/sessions.sh"; then
        printf 'ok   second layout restore\n'
        SECOND=$(layout_snapshot)
        RESTORES_OK=1
      else
        printf 'FAIL second layout restore\n' >&2
        FAILED=1
      fi
    else
      printf 'FAIL first layout restore\n' >&2
      FAILED=1
    fi

    if (( RESTORES_OK )) && [[ "$FIRST" == "$SECOND" ]]; then
      printf 'ok   layout is idempotent\n'
    elif (( RESTORES_OK )); then
      printf 'FAIL layout changed on second restore\n' >&2
      FAILED=1
    fi

    check "directory display" test -n \
      "$("$CONFIG_DIR/scripts/directory.sh" "$STAGING_HOME")"
  else
    printf 'FAIL skipped layout checks (no server)\n' >&2
    FAILED=1
  fi
fi

# ----- Result -----

if (( FAILED )); then
  printf 'tmux check FAILED\n' >&2
  exit 1
fi
printf 'tmux check passed\n'
