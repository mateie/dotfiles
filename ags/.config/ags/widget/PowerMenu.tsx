import app from "ags/gtk4/app"
import { Astal, Gtk, Gdk } from "ags/gtk4"
import { execAsync } from "ags/process"
import Graphene from "gi://Graphene"
import { uptime, userName } from "./util"

const { TOP, BOTTOM, LEFT, RIGHT } = Astal.WindowAnchor

const actions = [
  {
    key: "L",
    label: "Lock",
    icon: "system-lock-screen-symbolic",
    cmd: "loginctl lock-session",
  },
  {
    key: "O",
    label: "Log Out",
    icon: "system-log-out-symbolic",
    cmd: "hyprctl dispatch 'hl.dsp.exit()'",
  },
  {
    key: "S",
    label: "Suspend",
    icon: "system-suspend-symbolic",
    cmd: "systemctl suspend",
  },
  {
    key: "R",
    label: "Reboot",
    icon: "system-reboot-symbolic",
    cmd: "systemctl reboot",
  },
  {
    key: "P",
    label: "Shut Down",
    icon: "system-shutdown-symbolic",
    cmd: "systemctl poweroff",
  },
]

export default function PowerMenu() {
  let win: Astal.Window
  let content: Gtk.Box

  function run(cmd: string) {
    win.visible = false
    execAsync(["sh", "-c", cmd])
  }

  function onKey(_e: Gtk.EventControllerKey, keyval: number) {
    if (keyval === Gdk.KEY_Escape) {
      win.visible = false
      return
    }
    const name = Gdk.keyval_name(keyval)?.toUpperCase()
    const action = actions.find((a) => a.key === name)
    if (action) run(action.cmd)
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
        orientation={Gtk.Orientation.VERTICAL}
        spacing={18}
      >
        <box orientation={Gtk.Orientation.VERTICAL} spacing={2}>
          <label class="power-title" label={`Goodbye, ${userName()}`} />
          <label class="power-sub" label={uptime((u) => `Up ${u}`)} />
        </box>
        <box spacing={12}>
          {actions.map((a) => (
            <button onClicked={() => run(a.cmd)}>
              <box orientation={Gtk.Orientation.VERTICAL} spacing={8}>
                <image iconName={a.icon} pixelSize={34} />
                <label label={a.label} />
                <label class="key" label={a.key} />
              </box>
            </button>
          ))}
        </box>
      </box>
    </window>
  )
}
