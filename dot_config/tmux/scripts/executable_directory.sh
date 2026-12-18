#!/usr/bin/env bash

# ----- Directory Display -----

set -euo pipefail

MAX_LENGTH=40

DIR="${1:-$PWD}"
OUTPUT=""

# Keep the leading repo or home component when a path is too long.
truncate_path() {
  local path=$1
  local -a parts=()

  IFS='/' read -r -a parts <<< "$path"

  if (( ${#parts[@]} < 2 )); then
    printf '%s\n' "$path"
    return
  fi

  local prefix=${parts[0]}
  if [[ -z "$prefix" ]]; then
    prefix="/${parts[1]}"
  fi

  printf '%s/…/%s\n' "$prefix" "${parts[-1]}"
}

# Prefer the Git repository root when inside a repository.
if GIT_ROOT=$(git -C "$DIR" rev-parse --show-toplevel 2>/dev/null); then
  REPO_NAME="${GIT_ROOT##*/}"
  RELATIVE_DIR="${DIR#"$GIT_ROOT"}"

  if [[ -z "$RELATIVE_DIR" ]]; then
    OUTPUT="$REPO_NAME"
  else
    OUTPUT="${REPO_NAME}${RELATIVE_DIR}"
  fi
# Otherwise, display paths relative to HOME when possible.
elif [[ "$DIR" == "$HOME" ]]; then
  OUTPUT="~"
elif [[ "$DIR" == "$HOME"/* ]]; then
  # shellcheck disable=SC2088 # literal tilde for display, not expansion
  OUTPUT="~/${DIR#"$HOME"/}"
else
  OUTPUT="$DIR"
fi

if (( ${#OUTPUT} > MAX_LENGTH )); then
  OUTPUT=$(truncate_path "$OUTPUT")
fi

printf '%s\n' "$OUTPUT"
