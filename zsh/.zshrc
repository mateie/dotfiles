HISTFILE=~/.zsh_history
HISTSIZE=10000
SAVEHIST=10000
setopt share_history hist_ignore_all_dups autocd
bindkey -e

autoload -Uz compinit && compinit
zstyle ':completion:*' menu select

alias ls='eza --icons --group-directories-first'
alias ll='eza -la --icons --git --group-directories-first'
alias cat='bat --paging=never'

alias agsr='ags quit 2>/dev/null; setsid -f ags run >/dev/null 2>&1'
alias agslog='ags quit 2>/dev/null; ags run'

eval "$(mise activate zsh)"
eval "$(starship init zsh)"

source /usr/share/zsh/plugins/zsh-autosuggestions/zsh-autosuggestions.zsh
source /usr/share/zsh/plugins/zsh-syntax-highlighting/zsh-syntax-highlighting.zsh