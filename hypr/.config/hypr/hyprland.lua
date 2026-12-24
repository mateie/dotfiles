local c = require("colors")

------------------
---- MONITORS ----
------------------
-- Matched by model, not port name: port names (DP-1..4) change when GPUs are added/removed
local ASUS = "desc:ASUSTek COMPUTER INC VG248 LBLMQS130899"
local ACER = "desc:Acer Technologies SB220Q TERAA0012400"

-- ASUS left at 165 Hz (main), Acer right
hl.monitor({ output = ASUS, mode = "1920x1080@164.92", position = "0x0",    scale = 1 })
hl.monitor({ output = ACER, mode = "1920x1080@60",     position = "1920x0", scale = 1 })

-- Workspace 1 always lives on the ASUS; every other workspace opens wherever you are
hl.workspace_rule({ workspace = "1", monitor = ASUS, default = true, persistent = true })

-----------------
---- PROGRAMS ---
-----------------
local terminal    = "ghostty"
local fileManager = "dolphin"
local browser     = "helium-browser"
local menu        = "ags toggle launcher"
local dropdown    = "ghostty --class=com.azrael.dropdown"
local cursor      = "Bibata-Blood"

-- Region pick for screenshots/OCR/recording. The short sleep lets slurp's overlay
-- finish fading out, so its red border never ends up in the capture.
local SLURP  = "slurp -b 0a0a0a99 -c e0112bff"
local REGION = [[g=$(]] .. SLURP .. [[) && sleep 0.2 &&]]

-------------------
---- AUTOSTART ----
-------------------
hl.on("hyprland.start", function()
  hl.exec_cmd("awww-daemon")
  hl.exec_cmd("sleep 1; $HOME/.local/bin/setwall --restore") -- brings back a video wallpaper
  hl.exec_cmd("wl-paste --watch cliphist store")
  hl.exec_cmd("ags run")
  hl.exec_cmd(dropdown)
  hl.exec_cmd("$HOME/.local/bin/wallcycle 15") -- slideshow: next wallpaper + theme every 15 min
  hl.exec_cmd("$HOME/.local/bin/wallspaces")
  hl.exec_cmd("hyprctl setcursor " .. cursor .. " 24")

  -- Hyprland hands workspace 1 to whichever monitor it finds first.
  -- Once monitors settle, put it back on the ASUS.
  hl.timer(function()
    hl.dispatch(hl.dsp.workspace.move({ workspace = 1, monitor = ASUS }))
    hl.dispatch(hl.dsp.focus({ workspace = 1 }))
  end, { timeout = 800, type = "oneshot" })
end)

-------------------------------
---- ENVIRONMENT VARIABLES ----
-------------------------------
-- Render on the RTX 5070 only (stable udev alias); leaves the iGPU free for VMs
hl.env("AQ_DRM_DEVICES", "/dev/dri/nvidia-dgpu")
hl.env("LIBVA_DRIVER_NAME", "nvidia")
hl.env("__GLX_VENDOR_LIBRARY_NAME", "nvidia")
hl.env("ELECTRON_OZONE_PLATFORM_HINT", "auto")
hl.env("XCURSOR_THEME", cursor)
hl.env("XCURSOR_SIZE", "24")
hl.env("HYPRCURSOR_SIZE", "24")
hl.env("QT_QPA_PLATFORM", "wayland;xcb")
hl.env("QT_QPA_PLATFORMTHEME", "qt6ct")

-----------------------
---- LOOK AND FEEL ----
-----------------------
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
    active_opacity = 0.97,
    inactive_opacity = 0.88,
    dim_inactive = true,
    dim_strength = 0.15,

    shadow = {
      enabled = true,
      range = 8,
      render_power = 3,
      color = c.glow,              -- subtle accent glow around the focused window
      color_inactive = 0x00000000, -- no glow on the others
    },

    blur = {
      enabled = true,
      variant = 0,   -- kawase (cheapest). 8 = acrylic if you want the glass look back
      size = 5,
      passes = 2,
      noise = 0.02,
      vibrancy = 0.2,
      popups = false,
      new_optimizations = true,
    },

    wobble = {
      enabled = true,  -- set to false to compare smoothness
      intensity = 0.2,
    },
  },

  -- Tabbed window groups: sharp tab bar in the theme colors
  group = {
    col = {
      border_active   = { colors = { c.redHi, c.redLo }, angle = 45 },
      border_inactive = c.inactive,
    },
    groupbar = {
      font_family = "Rubik",
      font_size = 10,
      height = 18,
      indicator_height = 2,
      rounding = 0,
      gradients = false,
      text_color = c.text,
      text_color_inactive = c.muted,
      col = {
        active   = c.redHi,
        inactive = c.raised,
      },
    },
  },

  animations = { enabled = true },
  dwindle = { preserve_split = true },

  cursor = {
    no_hardware_cursors = 0, -- use hardware cursors
    use_cpu_buffer = 1,      -- makes hardware cursors work properly on NVIDIA
  },

  render = {
    direct_scanout = 2,      -- auto: fullscreen games bypass the compositor
  },

  misc = {
    force_default_wallpaper = 0,
    disable_hyprland_logo = true,
    enable_swallow = true,                            -- GUI apps launched from Ghostty replace it
    swallow_regex = "^(com\\.mitchellh\\.ghostty)$",
  },

  input = {
    kb_layout = "us",
    follow_mouse = 2,       -- click to focus; hover doesn't steal focus
    sensitivity = 0,        -- -1.0 to 1.0, 0 = no change
    accel_profile = "flat", -- no mouse acceleration: 1:1 movement
  },
})

--------------------
---- ANIMATIONS ----
--------------------
-- Smooth deceleration curves, no overshoot
hl.curve("out",    { type = "bezier", points = { {0.23, 1},   {0.32, 1} } })
hl.curve("inOut",  { type = "bezier", points = { {0.65, 0.05}, {0.36, 1} } })
hl.curve("linear", { type = "bezier", points = { {0, 0},       {1, 1} } })

hl.animation({ leaf = "global",           enabled = true, speed = 8,   bezier = "out" })
hl.animation({ leaf = "windowsIn",        enabled = true, speed = 3.5, bezier = "out", style = "popin 85%" })
hl.animation({ leaf = "windowsOut",       enabled = true, speed = 2.5, bezier = "out", style = "popin 85%" })
hl.animation({ leaf = "windowsMove",      enabled = true, speed = 3.5, bezier = "out" })
hl.animation({ leaf = "fade",             enabled = true, speed = 3,   bezier = "out" })
hl.animation({ leaf = "border",           enabled = true, speed = 5,   bezier = "out" })
hl.animation({ leaf = "workspaces",       enabled = true, speed = 3.5, bezier = "out", style = "slide" })
hl.animation({ leaf = "specialWorkspace", enabled = true, speed = 3,   bezier = "out", style = "slidevert" })
hl.animation({ leaf = "layers",           enabled = true, speed = 3,   bezier = "out", style = "slide" })

-------------------
---- GAME MODE ----
-------------------
-- SUPER+G: strip all effects (and pause a video wallpaper) for max FPS; press again to restore.
-- The current state is read from Hyprland itself (are animations on?),
-- and restoring reloads this file, which resets everything above.
local MPV_PAUSE  = [[for socket in "$XDG_RUNTIME_DIR"/mpvpaper*.sock; do echo '{"command":["set_property","pause",true]}' | socat - "$socket" 2>/dev/null; done]]
local MPV_RESUME = [[for socket in "$XDG_RUNTIME_DIR"/mpvpaper*.sock; do echo '{"command":["set_property","pause",false]}' | socat - "$socket" 2>/dev/null; done]]

local function toggleGameMode()
  local effectsOn = hl.get_config("animations.enabled")

  if effectsOn then
    hl.config({
      animations = { enabled = false },
      general = { gaps_in = 0, gaps_out = 0, border_size = 1 },
      decoration = {
        active_opacity = 1.0,
        inactive_opacity = 1.0,
        dim_inactive = false,
        shadow = { enabled = false },
        blur = { enabled = false },
        wobble = { enabled = false },
      },
    })
    hl.exec_cmd("notify-send -u low 'Game Mode On' 'Effects disabled for max FPS'")
    hl.exec_cmd(MPV_PAUSE)
  else
    hl.dispatch(hl.dsp.reload_config())
    hl.exec_cmd("notify-send -u low 'Game Mode Off' 'Effects restored'")
    hl.exec_cmd(MPV_RESUME)
  end
end

local SHADER_DIR = os.getenv("HOME") .. "/.config/hypr/shaders/"
local SHADER_STATE = os.getenv("HOME") .. "/.cache/hypr-shader"
local SHADERS = { "", "grayscale", "blood" }
local SHADER_LABELS = { grayscale = "Grayscale", blood = "Blood Tint" }

local function savedShader()
  local file = io.open(SHADER_STATE, "r")
  if not file then return "" end
  local name = file:read("l") or ""
  file:close()
  return SHADER_LABELS[name] and name or ""
end

local function applyShader(name)
  local path = name == "" and "" or SHADER_DIR .. name .. ".glsl"
  hl.config({ decoration = { screen_shader = path } })
end

local function cycleShader()
  local current = savedShader()
  local nextName = SHADERS[1]
  for i, name in ipairs(SHADERS) do
    if name == current then nextName = SHADERS[i % #SHADERS + 1] end
  end
  local file = io.open(SHADER_STATE, "w")
  if file then
    file:write(nextName)
    file:close()
  end
  applyShader(nextName)
  hl.exec_cmd("notify-send -u low 'Screen Shader' '" .. (SHADER_LABELS[nextName] or "Off") .. "'")
end

applyShader(savedShader())

---------------------------------
---- MOVE WORKSPACE TO MONITOR --
---------------------------------
-- Sends the workspace you're on (all its windows) to the nearest monitor in that direction.
-- Uses the monitor under the cursor, so it works from either screen.
local function moveWorkspaceToMonitor(dir)
  local cur = hl.get_monitor_at_cursor()
  if not (cur and cur.active_workspace) then return end
  local target = nil
  for _, m in ipairs(hl.get_monitors()) do
    if m.name ~= cur.name
      and ((dir == "left" and m.x < cur.x) or (dir == "right" and m.x > cur.x)) then
      if not target or math.abs(m.x - cur.x) < math.abs(target.x - cur.x) then target = m end
    end
  end
  if target then
    hl.dispatch(hl.dsp.workspace.move({ workspace = cur.active_workspace.id, monitor = target.name }))
  end
end

---------------------
---- KEYBINDINGS ----
---------------------
local mod = "SUPER"

-- Tap SUPER alone: launcher (fires on release, so SUPER+key combos don't trigger it)
hl.bind(mod .. " + SUPER_L", hl.dsp.exec_cmd(menu), { release = true })

-- Apps and windows
hl.bind(mod .. " + Q", hl.dsp.exec_cmd(terminal))
hl.bind(mod .. " + C", hl.dsp.window.close())
hl.bind(mod .. " + E", hl.dsp.exec_cmd(fileManager))
hl.bind(mod .. " + W", hl.dsp.exec_cmd(browser))
hl.bind(mod .. " + V", hl.dsp.window.float({ action = "toggle" }))
hl.bind(mod .. " + P", hl.dsp.window.pseudo())
hl.bind(mod .. " + J", hl.dsp.layout("togglesplit"))
hl.bind(mod .. " + M", hl.dsp.exec_cmd("hyprctl dispatch 'hl.dsp.exit()'"))

-- Fullscreen: SUPER+F covers everything (bar included), SUPER+SHIFT+F maximizes (keeps bar and gaps)
hl.bind(mod .. " + F",         hl.dsp.window.fullscreen({ mode = "fullscreen", action = "toggle" }))
hl.bind(mod .. " + SHIFT + F", hl.dsp.window.fullscreen({ mode = "maximized",  action = "toggle" }))

-- Dropdown terminal: SUPER+Enter shows/hides it,
-- SUPER+SHIFT+Enter relaunches it if you closed it
hl.bind(mod .. " + Return",         hl.dsp.workspace.toggle_special("dropdown"))
hl.bind(mod .. " + SHIFT + Return", hl.dsp.exec_cmd(dropdown))

-- Shell
hl.bind(mod .. " + R",         hl.dsp.exec_cmd("ags toggle wallpapers"))
hl.bind(mod .. " + SHIFT + W", hl.dsp.exec_cmd("$HOME/.local/bin/wallcycle next"))
hl.bind(mod .. " + L",         hl.dsp.exec_cmd("loginctl lock-session"))
hl.bind(mod .. " + Escape",    hl.dsp.exec_cmd("ags toggle power"))
hl.bind(mod .. " + N",         hl.dsp.exec_cmd("ags toggle control"))
hl.bind(mod .. " + SHIFT + N", hl.dsp.exec_cmd("ags toggle notes"))
hl.bind(mod .. " + Tab",       hl.dsp.exec_cmd("ags toggle overview"))
hl.bind(mod .. " + slash",     hl.dsp.exec_cmd("ags toggle cheatsheet"))
hl.bind(mod .. " + G",         toggleGameMode)
hl.bind(mod .. " + SHIFT + G", cycleShader)
hl.bind(mod .. " + SHIFT + R", hl.dsp.reload_config())

-- Alt+Tab switcher (release Alt to switch)
hl.bind("ALT + Tab",         hl.dsp.exec_cmd("ags request switcher next"))
hl.bind("ALT + SHIFT + Tab", hl.dsp.exec_cmd("ags request switcher prev"))

-- Tabbed groups: SUPER+T makes/dissolves a group, SUPER+CTRL+left/right switches tabs,
-- SUPER+ALT+arrow pulls the window into the neighbouring group, SUPER+CTRL+T pops it out
hl.bind(mod .. " + T",            hl.dsp.group.toggle())
hl.bind(mod .. " + CTRL + right", hl.dsp.group.next())
hl.bind(mod .. " + CTRL + left",  hl.dsp.group.prev())
hl.bind(mod .. " + CTRL + T",     hl.dsp.window.move({ out_of_group = true }))
for _, dir in ipairs({ "left", "right", "up", "down" }) do
  hl.bind(mod .. " + ALT + " .. dir, hl.dsp.window.move({ into_group = dir }))
end

-- Resize mode: SUPER+CTRL+R, then arrows resize (SHIFT = finer), Escape/Enter to leave
hl.bind(mod .. " + CTRL + R", hl.dsp.submap("resize"))
hl.define_submap("resize", function()
  hl.bind("right",         hl.dsp.window.resize({ x = 40,  y = 0,   relative = true }), { repeating = true })
  hl.bind("left",          hl.dsp.window.resize({ x = -40, y = 0,   relative = true }), { repeating = true })
  hl.bind("down",          hl.dsp.window.resize({ x = 0,   y = 40,  relative = true }), { repeating = true })
  hl.bind("up",            hl.dsp.window.resize({ x = 0,   y = -40, relative = true }), { repeating = true })
  hl.bind("SHIFT + right", hl.dsp.window.resize({ x = 10,  y = 0,   relative = true }), { repeating = true })
  hl.bind("SHIFT + left",  hl.dsp.window.resize({ x = -10, y = 0,   relative = true }), { repeating = true })
  hl.bind("SHIFT + down",  hl.dsp.window.resize({ x = 0,   y = 10,  relative = true }), { repeating = true })
  hl.bind("SHIFT + up",    hl.dsp.window.resize({ x = 0,   y = -10, relative = true }), { repeating = true })
  hl.bind("Escape", hl.dsp.submap("reset"))
  hl.bind("Return", hl.dsp.submap("reset"))
end)

-- Color picker: click anywhere, hex copied to clipboard
hl.bind(mod .. " + SHIFT + C", hl.dsp.exec_cmd("hyprpicker -a -f hex"))

-- OCR: select an area, the text in it is copied to the clipboard
hl.bind(mod .. " + SHIFT + T", hl.dsp.exec_cmd(REGION .. [[ grim -g "$g" - | tesseract stdin stdout -l eng 2>/dev/null | wl-copy && notify-send -u low 'Text Copied' "$(wl-paste | head -c 120)"]]))

-- Screenshots (saved + copied)
hl.bind("Print",         hl.dsp.exec_cmd(REGION .. [[ grim -g "$g" - | tee ~/Pictures/Screenshots/$(date +%F_%H-%M-%S).png | wl-copy]]))
hl.bind("SHIFT + Print", hl.dsp.exec_cmd([[grim - | tee ~/Pictures/Screenshots/$(date +%F_%H-%M-%S).png | wl-copy]]))
-- Screenshot + annotate: draw arrows/blur/crop, then Ctrl+C to copy or Ctrl+S to save
hl.bind("CTRL + Print",  hl.dsp.exec_cmd(REGION .. [[ grim -g "$g" - | satty --filename - --output-filename ~/Pictures/Screenshots/%Y-%m-%d_%H-%M-%S.png --copy-command wl-copy --early-exit]]))
-- Popup-safe screenshot: grabs the focused monitor with no selection overlay (open popovers stay open),
-- then crop/annotate in satty
hl.bind(mod .. " + CTRL + S", hl.dsp.exec_cmd([[grim -o "$(hyprctl monitors -j | jq -r '.[] | select(.focused) | .name')" - | satty --filename - --output-filename ~/Pictures/Screenshots/%Y-%m-%d_%H-%M-%S.png --copy-command wl-copy --early-exit]]))

-- Screen recording: press once to pick a region and start, again to stop
hl.bind(mod .. " + SHIFT + Print", hl.dsp.exec_cmd([[pkill -INT -x wf-recorder || { ]] .. REGION .. [[ wf-recorder -g "$g" -f ~/Videos/Recordings/$(date +%F_%H-%M-%S).mp4; }]]))

-- Scratchpad
hl.bind(mod .. " + S",         hl.dsp.workspace.toggle_special("magic"))
hl.bind(mod .. " + SHIFT + S", hl.dsp.window.move({ workspace = "special:magic" }))

-- Focus
for _, dir in ipairs({ "left", "right", "up", "down" }) do
  hl.bind(mod .. " + " .. dir, hl.dsp.focus({ direction = dir }))
end

-- Move the whole current workspace to the left/right monitor
hl.bind(mod .. " + SHIFT + left",  function() moveWorkspaceToMonitor("left") end)
hl.bind(mod .. " + SHIFT + right", function() moveWorkspaceToMonitor("right") end)

-- Workspaces
for i = 1, 10 do
  local key = i % 10
  hl.bind(mod .. " + " .. key,         hl.dsp.focus({ workspace = i }))
  hl.bind(mod .. " + SHIFT + " .. key, hl.dsp.window.move({ workspace = i }))
end
hl.bind(mod .. " + mouse_down", hl.dsp.focus({ workspace = "e+1" }))
hl.bind(mod .. " + mouse_up",   hl.dsp.focus({ workspace = "e-1" }))

-- Mouse move/resize
hl.bind(mod .. " + mouse:272", hl.dsp.window.drag(),   { mouse = true })
hl.bind(mod .. " + mouse:273", hl.dsp.window.resize(), { mouse = true })

-- Drag a window onto a bar workspace number to send it there
local dragged = nil

local function windowAtCursor()
  local pos = hl.get_cursor_pos()
  local mon = hl.get_monitor_at_cursor()
  if not (pos and mon and mon.active_workspace) then return nil end
  local wsid = mon.active_workspace.id
  local best = nil
  for _, w in ipairs(hl.get_windows()) do
    if w.workspace and w.workspace.id == wsid and not w.hidden
      and pos.x >= w.at.x and pos.x < w.at.x + w.size.x
      and pos.y >= w.at.y and pos.y < w.at.y + w.size.y then
      if not best or (w.floating and not best.floating) then best = w end
    end
  end
  return best
end

hl.bind(mod .. " + mouse:272", function()
  local w = windowAtCursor()
  dragged = w and w.address or nil
end)

hl.bind(mod .. " + mouse:272", function()
  local addr = dragged
  dragged = nil
  if not addr then return end
  local pos = hl.get_cursor_pos()
  local mon = hl.get_monitor_at_cursor()
  if not (pos and mon) then return end
  if pos.y - mon.y > 48 then return end -- only when released over the bar
  hl.exec_cmd(string.format("ags request wsdrop %s %d %s", mon.name, math.floor(pos.x - mon.x), addr))
end, { release = true })

-- Media keys
hl.bind("XF86AudioRaiseVolume", hl.dsp.exec_cmd("wpctl set-volume -l 1 @DEFAULT_AUDIO_SINK@ 5%+"), { locked = true, repeating = true })
hl.bind("XF86AudioLowerVolume", hl.dsp.exec_cmd("wpctl set-volume @DEFAULT_AUDIO_SINK@ 5%-"),      { locked = true, repeating = true })
hl.bind("XF86AudioMute",        hl.dsp.exec_cmd("wpctl set-mute @DEFAULT_AUDIO_SINK@ toggle"),     { locked = true })
hl.bind("XF86AudioPlay",        hl.dsp.exec_cmd("playerctl play-pause"), { locked = true })
hl.bind("XF86AudioNext",        hl.dsp.exec_cmd("playerctl next"),       { locked = true })
hl.bind("XF86AudioPrev",        hl.dsp.exec_cmd("playerctl previous"),   { locked = true })

---------------------------
---- DROPDOWN AUTO-HIDE ---
---------------------------
local DROPDOWN_CLASS = "com.azrael.dropdown"

local function dropdownOpen()
  for _, m in ipairs(hl.get_monitors()) do
    local sp = m.active_special_workspace
    if sp and sp.name and sp.name:find("dropdown", 1, true) then return true end
  end
  return false
end

local function hideDropdown()
  hl.dispatch(hl.dsp.workspace.toggle_special("dropdown"))
end

-- Any left click outside the dropdown hides it (the click still goes through)
hl.bind("mouse:272", function()
  if not dropdownOpen() then return end
  local pos = hl.get_cursor_pos()
  for _, w in ipairs(hl.get_windows()) do
    if w.class == DROPDOWN_CLASS
      and pos.x >= w.at.x and pos.x < w.at.x + w.size.x
      and pos.y >= w.at.y and pos.y < w.at.y + w.size.y then
      return -- clicked inside the dropdown
    end
  end
  hideDropdown()
end, { non_consuming = true })

-- Escape hides it while it's focused (Escape still reaches the terminal)
hl.bind("Escape", function()
  local w = hl.get_active_window()
  if w and w.class == DROPDOWN_CLASS then hideDropdown() end
end, { non_consuming = true })

-- Focusing another window (e.g. Alt+Tab) also hides it
hl.on("window.active", function(w)
  if w and w.class ~= DROPDOWN_CLASS and dropdownOpen() then hideDropdown() end
end)

---------------------
---- WINDOW RULES ---
---------------------
hl.window_rule({ name = "suppress-maximize", match = { class = ".*" }, suppress_event = "maximize" })

-- Any fullscreen window (videos, games) keeps the screen awake
hl.window_rule({ name = "idle-inhibit-fullscreen", match = { class = ".*" }, idle_inhibit = "fullscreen" })

-- XWayland menus/tooltips (Zoom etc.): don't steal focus, or they break/close
hl.window_rule({
  name = "fix-xwayland-popups",
  match = { class = "^$", title = "^$", xwayland = true, float = true, fullscreen = false, pin = false },
  no_focus = true,
})

-- Dropdown terminal: floats top-center on its own hidden workspace
hl.window_rule({
  name = "dropdown-terminal",
  match = { class = "^(com\\.azrael\\.dropdown)$" },
  workspace = "special:dropdown silent",
  float = true,
  size = { "monitor_w*0.7", "monitor_h*0.5" },
  move = { "monitor_w*0.15", "50" },
})

-- File pickers and dialogs: float centered instead of tiling
hl.window_rule({
  name = "float-dialogs",
  match = { title = "^(Open File|Open Files|Open Folder|Save File|Save As|Save Image|Select a File|Choose Files|File Upload|Export.*|Import.*)$" },
  float = true,
  center = true,
  size = { "monitor_w*0.5", "monitor_h*0.6" },
})

hl.window_rule({
  name = "float-portal-pickers",
  match = { class = "^(xdg-desktop-portal-gtk|org\\.freedesktop\\.impl\\.portal\\.desktop\\.kde)$" },
  float = true,
  center = true,
  size = { "monitor_w*0.5", "monitor_h*0.6" },
})

-- Password prompts and small utilities
hl.window_rule({
  name = "float-polkit",
  match = { class = "^(hyprpolkitagent|org\\.hyprland\\.hyprpolkitagent)$" },
  float = true,
  center = true,
})

hl.window_rule({
  name = "float-utilities",
  match = { class = "^(qt6ct|qt5ct|nm-connection-editor|org\\.pulseaudio\\.pavucontrol|blueman-manager)$" },
  float = true,
  center = true,
  size = { "monitor_w*0.45", "monitor_h*0.55" },
})

-- Zoom: float its popups/dialogs, keep the main windows tiled
hl.window_rule({
  name = "zoom-popups",
  match = { class = "^(zoom|Zoom)$", title = "negative:^(Zoom Workplace|Zoom Meeting|Meeting|Zoom)$" },
  float = true,
})

-- Picture-in-picture: pinned bottom-right on every workspace
hl.window_rule({
  name = "picture-in-picture",
  match = { title = "^(Picture-in-Picture|Picture in picture)$" },
  float = true,
  pin = true,
  keep_aspect_ratio = true,
  opaque = true,
  size = { "480", "270" },
  move = { "monitor_w-496", "monitor_h-286" },
})

-- Home workspaces for apps
hl.window_rule({ name = "ws-vesktop", match = { class = "^(vesktop|discord)$" }, workspace = "6 silent" })
hl.window_rule({ name = "ws-steam",   match = { class = "^(steam)$" },           workspace = "5 silent" })

-- Spotify sets its class after mapping, so a rule never matches; move it when the class appears
hl.on("window.class", function(w)
  if w.class == "Spotify" or w.class == "spotify" then
    hl.dispatch(hl.dsp.window.move({ workspace = 7, window = "address:" .. w.address, follow = false }))
  end
end)

-- Steam popups (friends list, settings, etc.) float; the main window doesn't
hl.window_rule({
  name = "steam-popups",
  match = { class = "^(steam)$", title = "negative:^(Steam)$" },
  float = true,
})


-- Games: own workspace, fully opaque, no effects
hl.window_rule({
  name = "games",
  match = { class = "^(steam_app_.*|gamescope)$" },
  workspace = "4",
  opaque = true,
  no_blur = true,
  no_shadow = true,
  no_wobble = true,
  idle_inhibit = "fullscreen",
})

--------------------
---- LAYER RULES ---
--------------------
-- Frosted blur behind the AGS shell (desktop = clock, now playing, lyrics panels)
hl.layer_rule({
  name = "shell-blur",
  match = { namespace = "^(bar|control|notifications|osd|overview|wallpapers|cheatsheet|switcher|notes|desktop)$" },
  blur = true,
  ignore_alpha = 0.3,
})

-- Control center and notifications slide in from the right edge
hl.layer_rule({
  name = "slide-from-right",
  match = { namespace = "^(control|notifications)$" },
  animation = "slide right",
})

-- Launcher, power menu, OSD, overview, wallpaper picker, cheatsheet, switcher and notes fade in place
hl.layer_rule({
  name = "fade-overlays",
  match = { namespace = "^(launcher|power|osd|overview|wallpapers|cheatsheet|switcher|notes)$" },
  animation = "fade",
})