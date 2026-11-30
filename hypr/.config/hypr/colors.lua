local c = {
  bg       = "rgb(0a0a0a)",
  surface  = "rgb(141414)",
  raised   = "rgb(1f1f1f)",
  inactive = "rgb(2a2a2a)",
  text     = "rgb(e6e6e6)",
  muted    = "rgb(8a8a8a)",
  red      = "rgb(b3001b)",
  redHi    = "rgb(e0112b)",
  redLo    = "rgb(5c0011)",
  glow     = "rgba(b3001b55)",
}

-- Wallpaper-derived accent written by bloodtheme (optional)
local ok, accent = pcall(require, "accent")
if ok and type(accent) == "table" then
  for k, v in pairs(accent) do c[k] = v end
end

return c