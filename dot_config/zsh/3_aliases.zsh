# ----- File Listing & Navigation -----

if (( $+commands[eza] )); then
  alias ls='eza --icons=auto --group-directories-first'
  alias ll='eza -l --no-permissions --no-user --icons=auto --group-directories-first'
  alias la='eza -la --no-permissions --no-user --icons=auto --group-directories-first'
  alias l='eza -laF --icons=auto --group-directories-first'
  alias lsg='eza -l --no-permissions --no-user --icons=auto --git --group-directories-first'
  alias tree='eza -T --icons=auto'
fi

if (( $+functions[z] )); then
  alias cd='z'
fi

# ----- Dotfiles & Configuration -----

alias zconf='nvim "$ZSH_CONFIG"'
alias conf='chezmoi'

# ----- Shortcuts -----

alias v='nvim'
alias cls='clear'
alias up='dnfnet --sudo upgrade -y --refresh'
