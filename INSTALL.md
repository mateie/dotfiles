# Installation

Sets up this rice on **Arch Linux**. It starts from a working base install: network, a normal user with `sudo`, and GPU drivers already installed.

The configs were written for one desktop (Intel CPU, NVIDIA GPU, two specific monitors). They run on other hardware once you do [step 4](#4-adapt-it-to-your-machine). Don't skip it: Hyprland may not start without it.

How everything works after installation is covered in the [README](README.md).

1. [Install packages](#1-install-packages)
2. [Clone and back up](#2-clone-and-back-up)
3. [Link the configs](#3-link-the-configs)
4. [Adapt it to your machine](#4-adapt-it-to-your-machine)
5. [Fonts, emoji, cursor and icons](#5-fonts-emoji-cursor-and-icons)
6. [Services and shell](#6-services-and-shell)
7. [First login](#7-first-login)
8. [Optional extras](#8-optional-extras)
9. [Problems](#9-problems)

---

## 1. Install packages

Official repos:

```bash
sudo pacman -Syu --needed \
  git base-devel stow \
  hyprland uwsm hypridle hyprlock hyprpicker hyprpolkitagent \
  xdg-desktop-portal-hyprland xdg-desktop-portal-gtk xdg-utils xdg-user-dirs sddm \
  awww dart-sass cava ffmpeg imagemagick jq socat python curl libnotify playerctl \
  cliphist wl-clipboard grim slurp satty wf-recorder tesseract tesseract-data-eng \
  pipewire pipewire-alsa pipewire-pulse wireplumber rtkit \
  networkmanager bluez bluez-utils \
  ghostty zsh zsh-autosuggestions zsh-syntax-highlighting zsh-completions \
  starship atuin zoxide fzf fd eza bat mise \
  btop fastfetch yazi zellij dolphin \
  breeze adw-gtk-theme papirus-icon-theme qt6-wayland \
  ttf-jetbrains-mono-nerd noto-fonts noto-fonts-cjk noto-fonts-emoji
```

If you don't have an AUR helper yet:

```bash
git clone https://aur.archlinux.org/paru-bin.git /tmp/paru-bin
cd /tmp/paru-bin && makepkg -si
```

AUR packages. AGS won't start if any of the `libastal` ones is missing:

```bash
paru -S --needed \
  aylurs-gtk-shell-git libastal-io-git libastal-git libastal-4-git \
  libastal-apps-git libastal-bluetooth-git libastal-hyprland-git \
  libastal-mpris-git libastal-network-git libastal-notifd-git \
  libastal-tray-git libastal-wireplumber-git \
  mpvpaper qt6ct-kde papirus-folders helium-browser-bin
```

`helium-browser-bin` is the browser on **Super + W**. To use another one, skip it and change `browser` near the top of `hyprland.lua`.

---

## 2. Clone and back up

```bash
git clone https://github.com/mateie/dotfiles ~/dotfiles
```

Stow refuses to overwrite existing files, so move any you have out of the way:

```bash
backup=~/config-backup-$(date +%F-%H%M%S)
mkdir -p "$backup"
cd ~
for item in .zshrc .config/{ags,btop,cava,fastfetch,hypr,qt6ct,yazi,zellij,gtk-4.0,kdeglobals,starship.toml} \
            .config/ghostty/{config,shaders,themes} .config/gtk-3.0/{gtk.css,settings.ini}; do
  if [ -e "$item" ]; then
    mkdir -p "$backup/$(dirname "$item")"
    mv "$item" "$backup/$item"
  fi
done
```

---

## 3. Link the configs

Create these folders **first**. If they don't exist, Stow links the whole folder into the repo, and apps then write their own files there.

```bash
mkdir -p ~/.local/{bin,state,share/{icons,fonts,emoji}} \
  ~/.config/{ghostty,gtk-3.0,vesktop/themes,spicetify/Themes} \
  ~/Pictures/{Wallpapers,Screenshots} ~/Videos/Recordings
```

Then link everything:

```bash
cd ~/dotfiles
stow -t ~ ags btop cava fastfetch ghostty gtk hypr qt scripts spicetify starship vesktop yazi zellij zsh
```

`sddm/`, `plymouth/` and `browser/` are not Stow packages. They are covered under [Optional extras](#8-optional-extras).

---

## 4. Adapt it to your machine

### Home folder

Three files contain the path `/home/azrael`. If your username is different:

```bash
cd ~/dotfiles
sed -i "s|/home/azrael|$HOME|g" \
  ghostty/.config/ghostty/config \
  hypr/.config/hypr/hyprlock.conf \
  qt/.config/qt6ct/qt6ct.conf
```

The lock screen also shows the name `Azrael` (`text = Azrael` in `hyprlock.conf`) and a picture from `~/.face`. Change the name and copy a square image there.

### GPU

Edit `~/.config/hypr/hyprland.lua`, section **ENVIRONMENT VARIABLES**:

| Your setup | What to do |
|---|---|
| One NVIDIA GPU | Delete the `AQ_DRM_DEVICES` line |
| AMD or Intel only | Delete the `AQ_DRM_DEVICES`, `LIBVA_DRIVER_NAME` and `__GLX_VENDOR_LIBRARY_NAME` lines |
| NVIDIA plus an iGPU, rendering only on NVIDIA | Keep all three and create the alias below |

`/dev/dri/nvidia-dgpu` is a custom alias that doesn't exist on a fresh system. To create it, find the card's PCI address with `lspci -D | grep -i nvidia`, then put it into this rule in place of `0000:01:00.0`:

```bash
echo 'KERNEL=="card*", KERNELS=="0000:01:00.0", SUBSYSTEM=="drm", SUBSYSTEMS=="pci", SYMLINK+="dri/nvidia-dgpu"' |
  sudo tee /etc/udev/rules.d/61-nvidia-dgpu.rules
sudo udevadm control --reload
sudo udevadm trigger --subsystem-match=drm

mkdir -p ~/.config/uwsm
echo 'export AQ_DRM_DEVICES=/dev/dri/nvidia-dgpu' > ~/.config/uwsm/env-hyprland

ls -l /dev/dri/nvidia-dgpu
```

The last command must show a link before you log in to Hyprland.

The bar reads GPU stats from `nvidia-smi` and the CPU temperature from Intel's `coretemp` sensor. On other hardware those values stay at 0.

### Monitors

You can do this after the first login, once `hyprctl monitors` works. Until then Hyprland picks a mode for each screen by itself.

1. Run `hyprctl monitors` and note each `description`.
2. At the top of `hyprland.lua`, replace the `ASUS` and `ACER` descriptions (keep the `desc:` prefix) and set your resolution, refresh rate and position. With one monitor, delete the `ACER` lines. `ASUS` is the main monitor.
3. In `~/.config/ags/widget/Desktop.tsx`, change `MAIN_MODEL = "VG248"` to part of your main monitor's model name. The desktop clock, player and lyrics only appear on the monitor it matches.

### Shell

`.zshrc` contains a few personal entries: the Android SDK path, `vpn-on` / `vpn-off`, and VS Code as `SUDO_EDITOR`. They're harmless, but change `SUDO_EDITOR` if you don't use VS Code.

---

## 5. Fonts, emoji, cursor and icons

**Rubik** (UI font). The system-wide copy is for the login screen:

```bash
mkdir -p ~/.local/share/fonts/Rubik && cd ~/.local/share/fonts/Rubik
curl -fLO "https://github.com/google/fonts/raw/main/ofl/rubik/Rubik%5Bwght%5D.ttf"
curl -fLO "https://github.com/google/fonts/raw/main/ofl/rubik/Rubik-Italic%5Bwght%5D.ttf"
sudo mkdir -p /usr/local/share/fonts/Rubik
sudo cp ./*.ttf /usr/local/share/fonts/Rubik/
fc-cache -f
```

**Emoji list** for the launcher's `;` search:

```bash
curl -fL https://raw.githubusercontent.com/github/gemoji/master/db/emoji.json -o ~/.local/share/emoji/emoji.json
```

**Red folder icons and dark GTK theme:**

```bash
papirus-folders -C red --theme Papirus-Dark
gsettings set org.gnome.desktop.interface color-scheme prefer-dark
gsettings set org.gnome.desktop.interface gtk-theme adw-gtk3-dark
gsettings set org.gnome.desktop.interface icon-theme Papirus-Dark
```

**Cursor.** The configs expect a theme named `Bibata-Blood`, a recolored Bibata that isn't packaged anywhere. Pick one:

- *Easy:* use the stock black Bibata.

  ```bash
  paru -S --needed bibata-cursor-theme-bin
  cd ~/dotfiles
  sed -i 's/Bibata-Blood/Bibata-Modern-Classic/' \
    hypr/.config/hypr/hyprland.lua gtk/.config/gtk-3.0/settings.ini gtk/.config/gtk-4.0/settings.ini
  ```

- *Original:* build the red one.

  ```bash
  sudo pacman -S --needed npm python-pipx
  pipx install clickgen
  git clone --depth 1 https://github.com/ful1e5/Bibata_Cursor.git /tmp/bibata
  cd /tmp/bibata
  npx cbmp -d svg/modern -o bitmaps/Bibata-Blood -bc '#0a0a0a' -oc '#e0112b' -wc '#b3001b'
  ~/.local/bin/ctgen configs/normal/x.build.toml -p x11 -d bitmaps/Bibata-Blood -n Bibata-Blood -c "Bibata Modern, blood red"
  cp -r themes/Bibata-Blood ~/.local/share/icons/
  ```

  If `ctgen` stops with `FileExistsError`, see [Cursor](README.md#cursor) in the README.

---

## 6. Services and shell

```bash
sudo systemctl enable --now NetworkManager bluetooth
sudo systemctl enable sddm
systemctl --user enable hypridle hyprpolkitagent
chsh -s /usr/bin/zsh
```

If another network manager or login manager is already enabled, disable it first. `hypridle` (auto-lock) and `hyprpolkitagent` (password prompts) are not started by `hyprland.lua`, so they need to be enabled here.

---

## 7. First login

1. Put at least two images, GIFs or videos in `~/Pictures/Wallpapers`. The slideshow needs two.
2. Reboot. On the login screen choose **Hyprland (uwsm-managed)**.
3. Press **Super + Q** for a terminal and set a wallpaper, which also generates the color theme:

   ```bash
   setwall ~/Pictures/Wallpapers/<file>
   ```

4. Finish the [monitor setup](#monitors), then run `hyprctl reload` and `agsr` (restarts the bar).

Check that it works:

| Try | Expected |
|---|---|
| Tap **Super** | Launcher opens |
| **Super + /** | Keybind cheatsheet |
| **Super + R** | Wallpaper picker; choosing one recolors the desktop |
| **Super + N** | Control center with Wi-Fi and Bluetooth |
| **Super + L** | Lock screen |

The slideshow changes the wallpaper and theme every 15 minutes. Pause it in the control center, or remove the `wallcycle 15` line from `hyprland.lua`.

---

## 8. Optional extras

### Login screen (SDDM)

```bash
sudo cp -r ~/dotfiles/sddm/blood /usr/share/sddm/themes/
sudo chown -R "$USER" /usr/share/sddm/themes/blood
sudo mkdir -p /etc/sddm.conf.d
printf '[Theme]\nCurrent=blood\n' | sudo tee /etc/sddm.conf.d/theme.conf
```

The `chown` lets `bloodtheme` recolor it along with the wallpaper.

### Boot splash (Plymouth)

```bash
sudo pacman -S --needed plymouth
sudo cp -r ~/dotfiles/plymouth/blood /usr/share/plymouth/themes/
sudo chown -R "$USER" /usr/share/plymouth/themes/blood
sudo plymouth-set-default-theme blood
```

Then add `plymouth` after `udev` (or `systemd`) in `HOOKS` in `/etc/mkinitcpio.conf`, add `splash` to your kernel command line, and rebuild with `sudo mkinitcpio -P` (`sudo limine-mkinitcpio` if you use `limine-mkinitcpio-hook`).

### Vesktop

`paru -S vesktop-bin`, then enable **blood** in Settings → Themes.

### Spotify

```bash
paru -S spotify spicetify-cli
sudo chmod a+wr /opt/spotify
sudo chmod -R a+wr /opt/spotify/Apps
```

Open Spotify and log in once, close it, then:

```bash
spicetify config current_theme Blood color_scheme Base custom_apps lyrics-plus
spicetify backup apply
```

### Browser theme

In Helium or any Chromium browser, open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked** and select `~/dotfiles/browser/blood-theme`.

### Server and CI chips in the bar

These are for the author's own services and need tokens. See [Secrets and Private Files](README.md#secrets-and-private-files-not-in-repo).

GPU passthrough, Secure Boot and audio fixes are also specific to the original machine and documented in the README.

---

## 9. Problems

| Symptom | Fix |
|---|---|
| Hyprland doesn't start or drops back to login | `AQ_DRM_DEVICES` points to a missing device. Press Ctrl + Alt + F3, log in, and redo the [GPU step](#gpu) |
| No bar, and tapping Super does nothing | Run `agslog` in a terminal to see the error. Usually a missing `libastal-*-git` package |
| Stow reports a conflict | A file is already there. Move it away and run `stow` again |
| No clock, player or lyrics on the desktop | `MAIN_MODEL` in `Desktop.tsx` doesn't match your monitor |
| `bloodtheme: skipping /usr/share/…` | Harmless if you skipped SDDM or Plymouth; otherwise run the `chown` from step 8 |
| No weather or avatar on the lock screen | `/home/azrael` is still in `hyprlock.conf`, or `~/.face` is missing |

More in the README's [Troubleshooting Log](README.md#troubleshooting-log).

### Uninstall

```bash
cd ~/dotfiles
stow -D -t ~ ags btop cava fastfetch ghostty gtk hypr qt scripts spicetify starship vesktop yazi zellij zsh
```

Then move your files back from `~/config-backup-*`.
