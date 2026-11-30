#!/usr/bin/env bash

# ----- tmux Configuration Check -----

set -euo pipefail

REAL_HOME=$HOME
CONFIG_DIR=$(realpath "${1:-$REAL_HOME/.config/tmux}")
STAGING_HOME=$(dirname "$(dirname "$CONFIG_DIR")")
SOCKET_DIR=$(mktemp -d)
FAILED=0

cleanup() {
  tmux kill-server 2>/dev/null || true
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

echo "Checking $CONFIG_DIR"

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

# ----- Isolated Server -----

unset TMUX
export HOME="$STAGING_HOME" TMUX_TMPDIR="$SOCKET_DIR"

check "config loads" tmux -f "$CONFIG_DIR/tmux.conf" new-session -d -s check

# session.sh relies on tmux; only run it when the server is up.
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

# ----- Result -----

if (( FAILED )); then
  printf 'tmux check FAILED\n' >&2
  exit 1
fi
printf 'tmux check passed\n'
