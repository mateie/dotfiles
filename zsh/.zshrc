HISTFILE=~/.zsh_history
HISTSIZE=10000
SAVEHIST=10000
setopt share_history hist_ignore_all_dups autocd
bindkey -e

autoload -Uz compinit && compinit
zstyle ':completion:*' menu select

export SUDO_EDITOR="code --wait"

alias ls='eza --icons --group-directories-first'
alias ll='eza -la --icons --git --group-directories-first'
alias cat='bat --paging=never'

# AGS: restart detached from the terminal / run attached to see errors
alias agsr='ags quit 2>/dev/null; setsid -f ags run >/dev/null 2>&1'
alias agslog='ags quit 2>/dev/null; ags run'

# fzf: blood-red theme, fd for fast file search that skips .git and node_modules
export FZF_DEFAULT_COMMAND='fd --type f --hidden --exclude .git --exclude node_modules'
export FZF_CTRL_T_COMMAND="$FZF_DEFAULT_COMMAND"
export FZF_ALT_C_COMMAND='fd --type d --hidden --exclude .git --exclude node_modules'
export FZF_DEFAULT_OPTS="
  --height 40% --layout reverse --border sharp --info inline-right
  --prompt '❯ ' --pointer '▌' --marker '▌'
  --color=bg:-1,bg+:#1f1f1f,fg:#8a8a8a,fg+:#e6e6e6
  --color=hl:#e0112b,hl+:#ff3355,info:#4a4a4a,border:#5c0011
  --color=prompt:#e0112b,pointer:#e0112b,marker:#e0112b,spinner:#b3001b,header:#8a8a8a"
export FZF_CTRL_T_OPTS="--preview 'bat --color=always --style=numbers --line-range=:200 {}'"
export FZF_ALT_C_OPTS="--preview 'eza --tree --level=2 --icons --color=always {}'"

eval "$(mise activate zsh)"
eval "$(starship init zsh)"
eval "$(zoxide init zsh)"
source <(fzf --zsh)

source /usr/share/zsh/plugins/zsh-autosuggestions/zsh-autosuggestions.zsh
source /usr/share/zsh/plugins/zsh-syntax-highlighting/zsh-syntax-highlighting.zsh
export PATH="$HOME/.local/bin:$PATH"
export ANDROID_HOME="$HOME/Android/Sdk"
export PATH="$PATH:$ANDROID_HOME/emulator:$ANDROID_HOME/platform-tools"

vpn-on() {
  sudo systemctl start gpd
  systemctl --user start gpa
}

vpn-off() {
  globalprotect disconnect
  systemctl --user stop gpa
  sudo systemctl stop gpd
}

# dotnetup: begin
if [ -x "$HOME/.dotnetup/dotnetup" ]; then
    eval "$("$HOME/.dotnetup/dotnetup" env script --shell zsh --dotnet --dotnetup)"
fi
# dotnetup: end

eval "$(atuin init zsh --disable-up-arrow)"
