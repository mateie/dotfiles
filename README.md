# Azrael's Dotfiles — Blood Rice

Arch Linux + Hyprland 0.57 (Lua config) + AGS v3. Black and blood-red, wallpaper-driven theming.
Windows is dual-booted and kept only for anti-cheat games.

> Installing on a new machine: see [INSTALL.md](INSTALL.md).
>
> Quick help on the desktop: **Super + /** opens the keybind cheatsheet.

---

## Contents

1. [System Overview](#system-overview)
2. [Repo Layout](#repo-layout)
3. [Commit Workflow (Important)](#commit-workflow-important)
4. [Secrets and Private Files (Not In Repo)](#secrets-and-private-files-not-in-repo)
5. [Hyprland](#hyprland)
6. [AGS Shell](#ags-shell)
7. [Theming and Wallpapers](#theming-and-wallpapers)
8. [Keybinds](#keybinds)
9. [GPU Setup](#gpu-setup)
10. [Boot (Limine + Secure Boot)](#boot-limine--secure-boot)
11. [Audio](#audio)
12. [Cursor](#cursor)
13. [VMs (KVM / VFIO / Looking Glass)](#vms-kvm--vfio--looking-glass)
14. [Troubleshooting Log](#troubleshooting-log)

---

## System Overview

| Part | What |
|---|---|
| CPU / GPU | i7-12700K, RTX 5070 (renders everything), Intel iGPU reserved for VM passthrough |
| Monitors | ASUS VG248 @ 165 Hz (main, left), Acer SB220Q @ 60 Hz (right) |
| Compositor | Hyprland 0.57, **Lua config** (`hyprland.lua`), launched via uwsm |
| Shell / widgets | AGS v3 (gnim, GTK4, TypeScript/TSX, SCSS) |
| Terminal | Ghostty (+ dropdown terminal), zsh, atuin |
| Bootloader | Limine with Secure Boot (sbctl) |
| Idle | hypridle: lock at 10 min, screens off at 11 min, **never suspend** |
| Input | 60% keyboard, click-to-focus, flat mouse accel |

---

## Repo Layout

```
~/dotfiles/
├── ags/.config/ags/          # AGS shell (app.tsx, style.scss, widget/*.tsx)
├── hypr/.config/hypr/        # hyprland.lua, colors.lua, accent.lua, hypridle.conf, hyprlock.conf, xdph.conf, shaders/, scripts/
├── ghostty/.config/ghostty/  # config + generated accent
├── scripts/.local/bin/       # bloodtheme, setwall, wallcycle, wallspaces
└── ...                       # other app configs
```

`~/.local/bin` is on `PATH` (set in `.zshrc`). `atuin init` must stay the **last line** of `.zshrc`.

---

## Commit Workflow (Important)

- **Commit locally only. Never push.**
- The repo must always be committed in the **default red** theme:

```bash
cd ~/dotfiles
bloodtheme --reset          # back to red so generated files are clean
git add -A
git commit -m "message"
setwall "$(setwall --current)"   # re-apply the wallpaper and its theme
```

- Run the last line from the workspace whose wallpaper should set the theme. With per-workspace wallpapers on, `setwall --current` is the focused workspace's wallpaper, while plain `bloodtheme` always uses the default one and can give you the wrong colors. If that workspace has no wallpaper of its own, this assigns it the default (`setwall --forget` undoes that).
- Pause the slideshow in the Control Center first, so `wallcycle` can't re-theme between the reset and the commit.

If a commit accidentally captured another theme's colors: `bloodtheme --reset && git add -A && git commit --amend --no-edit`.

---

## Secrets and Private Files (Not In Repo)

All of these live **outside** the dotfiles, mode `600` (`chmod 600 <file>`). Never commit them.

| File | Used by | Contents |
|---|---|---|
| `~/.config/forgejo-token` | Forgejo chip | Forgejo token, scope `notification:read` |
| `~/.config/dokploy-key` | Servers chip | Dokploy API key (`x-api-key`) |
| `~/.config/cf-access-token` | Servers chip | Cloudflare Access service token — line 1 client id, line 2 secret |
| `~/.config/mutualzz-status.json` | Servers / CI chips | Health-check URLs, GitHub repo, Dokploy URL (kept private so the server IP stays hidden behind the Cloudflare proxy) |

`mutualzz-status.json` shape:
```json
{
  "services": [
    { "name": "API",       "url": "https://…/health" },
    { "name": "Gateway",   "url": "https://…/health" },
    { "name": "Voice",     "url": "https://…/health" },
    { "name": "MC Bridge", "url": "https://…/health" },
    { "name": "Git",       "url": "https://…/api/healthz" }
  ],
  "github": "Mutualzz/mutualzz",
  "dokploy": "https://sys.mutualzz.com"
}
```

Dokploy sits behind **Cloudflare Access**. The widget sends the service-token headers (`CF-Access-Client-Id` / `CF-Access-Client-Secret`). A `302` from Dokploy means the token is missing or wrong.

---

## Hyprland

Config: `hypr/.config/hypr/hyprland.lua` (Lua — `hyprctl keyword` no longer works; edit the file and `hyprctl reload`). To try a setting live, use `hyprctl eval '<lua>'`, e.g. `hyprctl eval "hl.config({ decoration = { screen_shader = '' } })"`. Standard Lua `io` / `os` work inside the config.

- **Monitors are matched by description** (`desc:ASUSTek … VG248 …`), not port name. Port names (DP-1…) change when GPUs are added/removed.
- **Workspace 1 is always on the ASUS.** A rule pins it, and a timer on startup moves it back in case Hyprland grabs the other monitor first.
- **Home workspaces:** games → 4, Steam → 5, Vesktop → 6, Spotify → 7 (Spotify is moved by a `window.class` handler because it sets its class late).
- **Autostart:** awww-daemon, `setwall --restore`, cliphist, `ags run`, dropdown terminal, `wallcycle 15`, `wallspaces`, cursor. Vesktop/Spotify intentionally **not** autostarted.
- **Game Mode (Super + G):** disables animations, blur, shadows, gaps, wobble and pauses the video wallpaper. Press again to reload the config.
- **Screen shaders (Super + Shift + G):** cycles Off → Grayscale → Blood Tint (`shaders/*.glsl`, GLES 3.0). Set with `hl.config`, no hyprshade. The choice is saved in `~/.cache/hypr-shader` and re-applied on every config load, so `bloodtheme`'s `hyprctl reload` and the Game Mode restore don't turn it off.
- **Dropdown terminal:** class `com.azrael.dropdown` on `special:dropdown`. Hides on click outside, Escape, or focusing another window.
- **Groups (tabs), resize submap, swallow** (GUI apps launched from Ghostty replace it).
- **Layer rules:** blur behind AGS namespaces (`bar|control|notifications|osd|overview|wallpapers|cheatsheet|switcher|notes|desktop`).
- **Colors** come from `colors.lua` / `accent.lua` (generated by bloodtheme).

Other Hypr files:
- `hypridle.conf` — lock 600 s, DPMS off 660 s, no suspend.
- `hyprlock.conf` — blurred **screenshot** of the current screen as background (also works with video wallpapers), clock, date, avatar, weather (`scripts/weather.sh`), now playing (`scripts/nowplaying.sh`), and an hourly quote (`scripts/quote.sh`). The quote list mirrors `QUOTES` in `Desktop.tsx` and picks by hour the same way, so the lock screen and desktop agree — edit both lists together.
- `xdph.conf` — `screencopy { allow_token_by_default = true }` (stops Discord re-opening the screen-share picker).
- `~/.config/uwsm/env-hyprland` — also sets `AQ_DRM_DEVICES` (see GPU Setup).

---

## AGS Shell

Location: `ags/.config/ags/`. Restart: `ags quit; ags run`.

| File | What |
|---|---|
| `app.tsx` | Entry; loads all widgets, CSS reload request handler |
| `style.scss` | All styling; `@import "accent"` (generated). Sass `@import` deprecation warning is harmless |
| `widget/Bar.tsx` | Bar: workspaces (drop target), media chip with hover popover (prev/play/next/volume/mute), cava (idles, never hides), stats, Servers chip, Forgejo/CI chip |
| `widget/Servers.tsx` | Health checks for each service + Dokploy deploy status |
| `widget/Forgejo.tsx` | Forgejo notifications + GitHub Actions runs for Mutualzz (notifies on completion) |
| `widget/ControlCenter.tsx` | Super + N; Wi-Fi / Bluetooth row on top, player above notifications, slideshow controls |
| `widget/Network.tsx` | Wi-Fi and Bluetooth split toggles + dropdown lists (AstalNetwork / AstalBluetooth). Wi-Fi: connect, disconnect, inline password for new secured networks. Bluetooth: connect, disconnect, pair new devices, battery level; discovery runs only while the list is open |
| `widget/Launcher.tsx` | Tap Super; apps, plus prefixes `=` calc, `>` run, `:` clipboard (cliphist; images show as thumbnails cached in `~/.cache/cliphist-thumbs`, type `image` to list only images), `;` emoji, `/` files (`fd` over `~`, skips hidden, gitignored and `~/Android`), `?` web search |
| `widget/Desktop.tsx` | Desktop widgets on the ASUS only (see below) |
| `widget/Notes.tsx` | Super + Shift + N; autosaves `~/Documents/notes/quick.md` |
| `widget/WallpaperPicker.tsx` | Super + R; images, GIFs, videos (ffmpeg thumbnails) → `setwall` |
| `widget/Overview.tsx` | Super + Tab; workspace overview with drag-and-drop |
| `widget/Switcher.tsx` | Alt + Tab window switcher |
| `widget/Cheatsheet.tsx` | Super + /; keep in sync when adding binds |
| `widget/Clock.tsx` | Bar clock |

### Desktop widgets (`Desktop.tsx`)
All on layer **BOTTOM**, namespace `desktop`, frosted `.desk-panel` background, rebuilt when monitors change.
- **Clock + quote** (bottom-left) — public-domain quotes, rotates hourly.
- **Now Playing** (bottom-right) — scroll = volume, seek slider, click cover = focus the player.
- **Synced Lyrics** (top-right) — from LRCLIB (`/api/get`, then `/api/search`), fetched with **curl** (ags `fetch` silently failed). Only the current line animates (crossfade); fixed size. Logs `lyrics: …` lines to the terminal running `ags run`.

### AGS dependencies
Astal libraries: `libastal-git`, `-4`, `-apps`, `-hyprland`, `-io`, `-mpris`, `-notifd`, `-tray`, `-wireplumber`, **`-bluetooth`, `-network`** (all `-git` from the AUR). If one is missing, AGS fails to start entirely. After installing a new one, run `ags types` in `ags/.config/ags/` so the editor knows its types (`@girs/` is gitignored).

### AGS gotchas
- Layer-shell windows: put **`visible` as the last prop**, otherwise the window maps on the TOP layer (desktop widgets drew over windows).
- GJS has **no `URLSearchParams`** — use the `qs()` helper.
- `createPoll` only runs while something is subscribed.
- Gdk monitor typing: `monitor as Gdk.Monitor`.

---

## Theming and Wallpapers

Scripts in `scripts/.local/bin/`:

| Command | What |
|---|---|
| `bloodtheme` | Generates a theme from the current wallpaper: perceptual (WCAG-luminance) shades, non-red hues capped at 0.45 saturation. Writes `_accent.scss`, `hypr/accent.lua`, `ghostty/accent`, swaps colors in app files, relinks the Vesktop theme |
| `bloodtheme --reset` | Back to default red (do this before committing); also rewrites the generated accent files |
| `bloodtheme --reds` | Red palette variants |
| `setwall <file>` | Images/GIFs via awww, videos via mpvpaper (output `ALL`, IPC socket `$XDG_RUNTIME_DIR/mpvpaper.sock`; per monitor `mpvpaper-<output>.sock`) |
| `setwall --restore` | Re-applies the last wallpaper on login |
| `setwall --workspaces` | Toggle per-workspace wallpapers (also "Per Workspace" in Control Center). While on, `setwall`, the picker and the slideshow set the **focused workspace's** wallpaper; workspaces without one show the default (the last wallpaper set while off). Stored in `~/.local/state/wallspaces/<id>` |
| `setwall --forget` | Focused workspace goes back to the default wallpaper |
| `wallspaces` | Autostarted listener on Hyprland's event socket; on workspace/monitor focus changes it runs `setwall --sync`, which swaps the wallpaper per monitor (fade, no re-theme). The accent follows the wallpaper you last set, not workspace switches |
| `wallcycle 15` | Slideshow: new wallpaper + theme every 15 min |
| `wallcycle next / toggle / shuffle / active` | Slideshow controls (also in Control Center) |

### What follows the wallpaper
- **Generated files:** AGS (`_accent.scss`), Hyprland (`accent.lua`), Ghostty (`accent`).
- **Swapped in place (`SWAP_FILES`):** VS Code, Vesktop, GTK 3/4, KDE/Qt (kdeglobals, Blood.colors, qt6ct), hyprlock, Starship, btop, zellij, yazi, Fastfetch (hex colors), cava (`config` gradient; the bar's `bar.conf` is styled by AGS).
- **Generated from the red originals in the repo (`SYSTEM_THEMES`):** SDDM (`Main.qml` hexes, hue-shifted `background.jpg`) and Plymouth (hue-shifted `bg.png`, `bar.png`), written into `/usr/share/{sddm,plymouth}/themes/blood`. One-time setup: `sudo chown -R $USER /usr/share/sddm/themes/blood /usr/share/plymouth/themes/blood` (until then they're skipped with a hint). SDDM and the shutdown splash update immediately; the **boot** splash lives in the initramfs, so it only changes after `sudo limine-mkinitcpio` (or the next kernel update). Edit the repo copies, never the `/usr/share` ones.
- **Not themed:** Spotify (re-theming restarts it).

### Adding an app to bloodtheme
1. Its config must use the exact hexes from `ORIGINAL` (`b3001b`, `e0112b`, `5c0011`, `ff3355`, `8c0015`). Other colors (greys, off-reds) are left alone, so change stray reds to one of these.
2. Run `bloodtheme --reset` **first**, then add the path (under `~/.config`, the stow symlink is fine) to `SWAP_FILES`, then run `bloodtheme` straight away. The swap goes from the last applied palette (`~/.cache/bloodtheme/palette.json`) to the new one, so a file added while a non-red palette is active never matches. `wallcycle` can run `bloodtheme` at any moment, so don't leave a gap between these steps.
3. Use `f"{HOME}/..."` — `${HOME}` is shell syntax and gives a path that is silently skipped.

Apps that only read their theme at startup (btop, yazi) need a restart; Starship and zellij pick changes up on their own.

### Notes
- **Vesktop** needs the theme toggled off/on to pick up a new theme (symlink is relinked automatically).
- **VS Code** follows the theme via its color settings; if a panel goes blank, clear its `Service Worker`, `Cache`, `GPUCache` dirs.

---

## Keybinds

Full list: **Super + /**. Highlights:

| Keys | Action |
|---|---|
| Super (tap) | Launcher |
| Super + Q / W / E | Terminal / Browser / Files |
| Super + Enter | Dropdown terminal (Shift = relaunch) |
| Super + F / Shift + F | Fullscreen / Maximize |
| Super + V / P / J / C | Float / Pseudo / Split / Close |
| Super + T, Ctrl + ←/→, Alt + Arrows, Ctrl + T | Groups: toggle, switch tab, join, leave |
| Super + Ctrl + R | Resize mode (arrows, Shift = fine, Esc) |
| Super + 1–0 / Shift + 1–0 | Workspace / move window |
| Super + Drag to bar | Send window to that workspace |
| Super + Tab / Alt + Tab | Overview / Switcher |
| Super + S / Shift + S | Scratchpad / send to scratchpad |
| Super + N / R / Shift + W | Control Center / Wallpapers / Next wallpaper |
| Super + Shift + N | Quick Notes |
| Super + G / Shift + G | Game Mode / Screen shader (Off → Grayscale → Blood Tint) |
| Super + L / Esc / M | Lock / Power menu / Log out |
| Print / Shift + Print / Ctrl + Print | Region / screen / annotate (satty) |
| Super + Ctrl + S | Screenshot focused monitor → satty (keeps popups open) |
| Super + Shift + Print | Record region (press again to stop) |
| Super + Shift + C / T | Color picker / OCR to clipboard |

When adding a bind: update `hyprland.lua` **and** `widget/Cheatsheet.tsx`.

---

## GPU Setup

Goal: Hyprland renders only on the RTX 5070; the iGPU stays free for VM passthrough.

- udev rule `/etc/udev/rules.d/61-nvidia-dgpu.rules` creates a stable alias **`/dev/dri/nvidia-dgpu`**.
- `AQ_DRM_DEVICES=/dev/dri/nvidia-dgpu` set in `hyprland.lua` **and** `~/.config/uwsm/env-hyprland`.
- Check: `ls -l /dev/dri/nvidia-dgpu`; `udevadm test` on the card should show the rule matching.

---

## Boot (Limine + Secure Boot)

- Kernel cmdline in `/etc/default/limine` includes `intel_iommu=on iommu=pt`.
- Limine theme wallpaper needs its **b2sum hash** in `limine.conf` (a `PASTE-HASH-HERE` placeholder = no theme).
- After editing Limine config: enroll config, copy `BOOTX64.EFI`, then `sbctl verify`.

---

## Audio

- PipeWire. Defaults: SteelSeries Arctis for output and mic (`wpctl status`, `wpctl set-default <id>` — IDs change, re-check).
- **Minecraft crackle fix:** `~/.alsoftrc` forces OpenAL to Pulse instead of JACK:
  ```ini
  [general]
  drivers = pulse
  period_size = 1024
  periods = 3
  ```
  `rtkit` installed for realtime scheduling.
- If devices disappear after restarting audio: restart `pipewire`, `pipewire-pulse`, `wireplumber` **in that order** (user services), then reset defaults.
- No UI sounds (intentional).

---

## Cursor

- **Bibata-Blood** — custom Bibata build in red (`#E0112B`) via clickgen `ctgen`.
- clickgen on Python 3.14 race (`FileExistsError`): patch to `os.path.lexists(link) or os.symlink(...)`.
- Set in `hyprland.lua` (`XCURSOR_THEME`, `hyprctl setcursor`). Needs a **relogin** to apply everywhere.

---

## VMs (KVM / VFIO / Looking Glass)

Purpose: testing Mutualzz (Electron / GPUI / Expo) on other OSes. Windows VM for testing; Ubuntu VM for Linux builds.

**iGPU passthrough (GVT-d):** Intel iGPU `8086:4680` is alone in IOMMU group 0.

Config files:
- `/etc/modprobe.d/vfio.conf`
  ```
  options vfio-pci ids=8086:4680
  softdep i915 pre: vfio-pci
  softdep xe pre: vfio-pci
  ```
- `/etc/mkinitcpio.conf`
  `MODULES=(vfio_pci vfio vfio_iommu_type1 nvidia nvidia_modeset nvidia_uvm nvidia_drm)` → `sudo mkinitcpio -P`
- **kvmfr** (Looking Glass B7): `static_size_mb=64` module option, loaded via modules-load, udev rule for permissions.
- `/etc/libvirt/qemu.conf`: `cgroup_device_acl` includes `/dev/kvmfr0`.

Verify after reboot:
```bash
lspci -nnk -s 00:02.0      # "Kernel driver in use: vfio-pci"
ls -l /dev/kvmfr0
looking-glass-client --version
```

**Windows VM settings:** Q35, OVMF with Secure Boot, VirtIO disk (load `viostor` driver during install), TPM, guest tools. Inside Windows: Memory Integrity **off**, no Hyper-V / WSL / Virtual Machine Platform. BIOS primary display may need to be set to IGD for GVT-d.

No anti-cheat evasion — anti-cheat games stay on the real Windows install.

---

## Troubleshooting Log

| Symptom | Cause / Fix |
|---|---|
| Workspace 1 on the wrong monitor | Port names changed after enabling iGPU → match monitors by `desc:`, startup timer moves ws 1 |
| Hyprland on the iGPU | udev alias + `AQ_DRM_DEVICES` (also in uwsm env) |
| Desktop widgets above windows | `visible` must be the last prop on layer windows |
| Lyrics stuck on "No Synced Lyrics" | ags `fetch` failed silently → curl via `execAsync` |
| Lyrics never loaded | No `URLSearchParams` in GJS → `qs()` helper |
| SCSS `$bright` / `$inactive` undefined | Variables defined at the top of `style.scss` |
| Popup closes when screenshotting | slurp steals focus → Super + Ctrl + S (no overlay) |
| Discord re-opens screen-share picker | `xdph.conf` `allow_token_by_default = true` |
| Zoom/Discord popups broken | `fix-xwayland-popups` rule (no_focus) + Zoom float rule |
| `bloodtheme: command not found` | `~/.local/bin` on PATH; check `.zshrc` line endings/newlines |
| Vesktop theme not updating | Toggle the theme off/on |
| VS Code blank panel | Clear Service Worker / Cache / GPUCache |
| Can't focus a window | It's on the `special:magic` scratchpad (Super + S) |
| Claude Code blank in VS Code | Same cache clear as above |
| Dokploy `000` / `302` | Placeholder URL / Cloudflare Access → service token headers |
| Minecraft audio crackle | OpenAL → Pulse in `~/.alsoftrc`, rtkit |
| Red cursor not showing | Relogin |
| Limine has no theme | Fill in wallpaper b2sum hash, re-enroll, `sbctl verify` |
| App stays red after adding it to `SWAP_FILES` | Palette and file out of sync (often `wallcycle` ran in between) → `bloodtheme --reset && bloodtheme` |
| Repo commit has a non-red AGS/Hypr accent | Old `--reset` didn't rewrite generated files; fixed — reset, then amend |
| AGS won't start after a pull/edit | A `gi://Astal…` import whose library isn't installed (e.g. bluetooth/network) |
| Screen shader not visible in screenshots | Expected: grim captures before the shader is applied |
| Hyprland option reads the old value right after `hyprctl reload` | Reload is async; wait ~1–2 s before `hyprctl getoption` |
