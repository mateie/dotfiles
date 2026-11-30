local c = require("colors")

-- Monitors: ASUS left at 165 Hz, Acer right
hl.monitor({ output = "DP-4", mode = "1920x1080@164.92", position = "0x0",    scale = 1 })
hl.monitor({ output = "DP-3", mode = "1920x1080@60",     position = "1920x0", scale = 1 })

-- NVIDIA + Electron
hl.env("LIBVA_DRIVER_NAME", "nvidia")
hl.env("__GLX_VENDOR_LIBRARY_NAME", "nvidia")
hl.env("ELECTRON_OZONE_PLATFORM_HINT", "auto")
hl.env("XCURSOR_SIZE", "24")
hl.env("HYPRCURSOR_SIZE", "24")
hl.env("XCURSOR_THEME", "Bibata-Modern-Classic")

local terminal    = "ghostty"
local fileManager = "dolphin"
local menu = "ags toggle launcher"

hl.on("hyprland.start", function()
  hl.exec_cmd("awww-daemon")
  hl.exec_cmd("wl-paste --watch cliphist store")
end)

hl.exec_cmd("ags run")

hl.config({
  general = {
    gaps_in = 4,
    gaps_out = 8,
    border_size = 2,
    col = {
      active_border   = { colors = { c.redHi, c.redLo }, angle = 45 },
      inactive_border = c.inactive,
    },
    layout = "dwindle",
  },
  decoration = {
    rounding = 0,
    shadow = { enabled = false },
    blur = { enabled = true, size = 3, passes = 1 },
  },
  animations = { enabled = true },
  dwindle = { preserve_split = true },
  misc = {
    force_default_wallpaper = 0,
    disable_hyprland_logo = true,
  },
  input = {
    kb_layout = "us",
    follow_mouse = 1,
    sensitivity = 0,
  },
})

-- Keybinds (defaults + reload)
local mod = "SUPER"
hl.bind(mod .. " + Q", hl.dsp.exec_cmd(terminal))
hl.bind(mod .. " + C", hl.dsp.window.close())
hl.bind(mod .. " + M", hl.dsp.exec_cmd("hyprctl dispatch 'hl.dsp.exit()'"))
hl.bind(mod .. " + E", hl.dsp.exec_cmd(fileManager))
hl.bind(mod .. " + V", hl.dsp.window.float({ action = "toggle" }))
hl.bind(mod .. " + R", hl.dsp.exec_cmd(menu))
hl.bind(mod .. " + P", hl.dsp.window.pseudo())
hl.bind(mod .. " + J", hl.dsp.layout("togglesplit"))
hl.bind(mod .. " + S", hl.dsp.workspace.toggle_special("magic"))
hl.bind(mod .. " + SHIFT + S", hl.dsp.window.move({ workspace = "special:magic" }))
hl.bind(mod .. " + SHIFT + R", function() hl.reload_config() end)
hl.bind(mod .. " + L", hl.dsp.exec_cmd("loginctl lock-session"))

for _, dir in ipairs({ "left", "right", "up", "down" }) do
  hl.bind(mod .. " + " .. dir, hl.dsp.focus({ direction = dir }))
end

for i = 1, 10 do
  local key = i % 10
  hl.bind(mod .. " + " .. key,         hl.dsp.focus({ workspace = i }))
  hl.bind(mod .. " + SHIFT + " .. key, hl.dsp.window.move({ workspace = i }))
end

hl.bind(mod .. " + mouse_down", hl.dsp.focus({ workspace = "e+1" }))
hl.bind(mod .. " + mouse_up",   hl.dsp.focus({ workspace = "e-1" }))

hl.bind(mod .. " + mouse:272", hl.dsp.window.drag(),   { mouse = true })
hl.bind(mod .. " + mouse:273", hl.dsp.window.resize(), { mouse = true })

hl.bind("Print", hl.dsp.exec_cmd([[grim -g "$(slurp -b 0a0a0a99 -c e0112bff)" - | tee ~/Pictures/Screenshots/$(date +%F_%H-%M-%S).png | wl-copy]]))
hl.bind("SHIFT + Print", hl.dsp.exec_cmd([[grim - | tee ~/Pictures/Screenshots/$(date +%F_%H-%M-%S).png | wl-copy]]))
hl.bind(mod .. " + Escape", hl.dsp.exec_cmd("ags toggle power"))
hl.bind(mod .. " + N", hl.dsp.exec_cmd("ags toggle control"))

hl.bind("XF86AudioRaiseVolume", hl.dsp.exec_cmd("wpctl set-volume -l 1 @DEFAULT_AUDIO_SINK@ 5%+"), { locked = true, repeating = true })
hl.bind("XF86AudioLowerVolume", hl.dsp.exec_cmd("wpctl set-volume @DEFAULT_AUDIO_SINK@ 5%-"),      { locked = true, repeating = true })
hl.bind("XF86AudioMute",        hl.dsp.exec_cmd("wpctl set-mute @DEFAULT_AUDIO_SINK@ toggle"),     { locked = true })

-- Ignore apps trying to maximize themselves
hl.window_rule({ name = "suppress-maximize", match = { class = ".*" }, suppress_event = "maximize" })