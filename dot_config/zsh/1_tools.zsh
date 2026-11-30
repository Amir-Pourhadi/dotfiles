# ----- Shell Options -----

setopt AUTO_CD
setopt AUTO_PUSHD
setopt PUSHD_IGNORE_DUPS
setopt INTERACTIVE_COMMENTS
setopt EXTENDED_GLOB

# ----- Vi Mode & Keybindings -----

bindkey -v

# ----- Vi Mode Cursor -----

# Ghostty's shell integration sets a bar at every prompt; its cursor feature is
# disabled in Ghostty so these hooks control the shape instead.
zle-keymap-select() {
  if [[ "$KEYMAP" == vicmd || "$KEYMAP" == visual ]]; then
    print -n -- $'\e[1 q'  # blinking block
  else
    print -n -- $'\e[5 q'  # blinking line
  fi
}
zle -N zle-keymap-select

zle-line-init() {
  zle-keymap-select
}
zle -N zle-line-init

autoload -Uz up-line-or-beginning-search
autoload -Uz down-line-or-beginning-search

zle -N up-line-or-beginning-search
zle -N down-line-or-beginning-search

# Search history using the current command prefix.
bindkey -M viins '^[[A' up-line-or-beginning-search
bindkey -M viins '^[[B' down-line-or-beginning-search
bindkey -M viins '^[OA' up-line-or-beginning-search
bindkey -M viins '^[OB' down-line-or-beginning-search

# Paste from the Wayland clipboard in vi command mode.
zle_clipboard_paste() {
  local clipboard

  clipboard=$(wl-paste) || return 1
  LBUFFER+="$clipboard"
}
zle -N zle_clipboard_paste
bindkey -M vicmd 'p' zle_clipboard_paste

# Bracketed paste
autoload -Uz bracketed-paste-magic
zle -N bracketed-paste bracketed-paste-magic

# ----- Completion -----

ZCOMPDUMP="${XDG_CACHE_HOME:-$HOME/.cache}/zcompdump-$ZSH_VERSION"

autoload -Uz compinit
if [[ ! -d "${ZCOMPDUMP:h}" ]]; then
  mkdir -p -- "${ZCOMPDUMP:h}"
fi
# Reuse the dump while still ignoring completion files with unsafe permissions.
compinit -i -d "$ZCOMPDUMP"

zstyle ':completion:*' menu select
zstyle ':completion:*' matcher-list 'm:{a-z}={A-Za-z}'
zstyle ':completion:*' list-colors "${(s.:.)LS_COLORS}"
zstyle ':completion:*' verbose yes

# ----- Command-Line Tools -----

if (( $+commands[zoxide] )); then
  eval "$(zoxide init zsh)"
fi

if (( $+commands[fzf] )); then
  source <(fzf --zsh)
fi

if (( $+commands[starship] )); then
  export STARSHIP_CONFIG="$HOME/.config/starship.toml"
  eval "$(starship init zsh)"
fi

# ----- FZF Tab -----

FZF_TAB_PLUGIN="$HOME/.local/share/fzf-tab/fzf-tab.plugin.zsh"

if [[ -r "$FZF_TAB_PLUGIN" ]]; then
  source "$FZF_TAB_PLUGIN"

  zstyle ':fzf-tab:*' switch-group ',' '.'
  zstyle ':fzf-tab:complete:cd:*' fzf-preview 'eza --icons=always -1 "$realpath"'
  zstyle ':fzf-tab:complete:*' fzf-preview 'bat --color=always --style=numbers --line-range=:200 "$realpath" 2>/dev/null'
fi

# ----- Suggestions & Highlighting -----

if [[ -r /usr/share/zsh-autosuggestions/zsh-autosuggestions.zsh ]]; then
  source /usr/share/zsh-autosuggestions/zsh-autosuggestions.zsh
fi

# Keep syntax highlighting last among ZLE plugins.
if [[ -r /usr/share/zsh-syntax-highlighting/zsh-syntax-highlighting.zsh ]]; then
  source /usr/share/zsh-syntax-highlighting/zsh-syntax-highlighting.zsh
fi
