import app from "ags/gtk4/app"
import { Astal, Gtk, Gdk } from "ags/gtk4"
import { execAsync } from "ags/process"
import Graphene from "gi://Graphene"

const { TOP, BOTTOM, LEFT, RIGHT } = Astal.WindowAnchor

const actions = [
  { label: "lock",     icon: "system-lock-screen-symbolic", cmd: "loginctl lock-session" },
  { label: "logout",   icon: "system-log-out-symbolic",     cmd: "hyprctl dispatch 'hl.dsp.exit()'" },
  { label: "suspend",  icon: "system-suspend-symbolic",     cmd: "systemctl suspend" },
  { label: "reboot",   icon: "system-reboot-symbolic",      cmd: "systemctl reboot" },
  { label: "shutdown", icon: "system-shutdown-symbolic",    cmd: "systemctl poweroff" },
]

export default function PowerMenu() {
  let win: Astal.Window
  let content: Gtk.Box

  function run(cmd: string) {
    win.visible = false
    execAsync(["sh", "-c", cmd])
  }

  function onKey(_e: Gtk.EventControllerKey, keyval: number) {
    if (keyval === Gdk.KEY_Escape) win.visible = false
  }

  function onClick(_e: Gtk.GestureClick, _n: number, x: number, y: number) {
    const [, rect] = content.compute_bounds(win)
    if (!rect.contains_point(new Graphene.Point({ x, y }))) {
      win.visible = false
      return true
    }
  }

  return (
    <window
      $={(ref) => (win = ref)}
      name="power"
      namespace="power"
      class="PowerMenu"
      application={app}
      anchor={TOP | BOTTOM | LEFT | RIGHT}
      exclusivity={Astal.Exclusivity.IGNORE}
      keymode={Astal.Keymode.EXCLUSIVE}
    >
      <Gtk.EventControllerKey onKeyPressed={onKey} />
      <Gtk.GestureClick onPressed={onClick} />
      <box
        $={(ref) => (content = ref)}
        class="power-content"
        valign={Gtk.Align.CENTER}
        halign={Gtk.Align.CENTER}
        spacing={12}
      >
        {actions.map((a) => (
          <button onClicked={() => run(a.cmd)}>
            <box orientation={Gtk.Orientation.VERTICAL} spacing={8}>
              <image iconName={a.icon} pixelSize={36} />
              <label label={a.label} />
            </box>
          </button>
        ))}
      </box>
    </window>
  )
}