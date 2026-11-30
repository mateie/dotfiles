import GLib from "gi://GLib"
import { createPoll } from "ags/time"
import { readFile } from "ags/file"

export const uptime = createPoll("", 60000, () => {
  const secs = Math.floor(Number(readFile("/proc/uptime").split(" ")[0]))
  const d = Math.floor(secs / 86400)
  const h = Math.floor((secs % 86400) / 3600)
  const m = Math.floor((secs % 3600) / 60)
  return d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${m}m` : `${m}m`
})

export function userName() {
  const real = GLib.get_real_name()
  const name = real && real !== "Unknown" ? real : GLib.get_user_name()
  return name.charAt(0).toUpperCase() + name.slice(1)
}
