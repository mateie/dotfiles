import app from "ags/gtk4/app"
import { Astal, Gtk, Gdk } from "ags/gtk4"
import Graphene from "gi://Graphene"

const { TOP, BOTTOM, LEFT, RIGHT } = Astal.WindowAnchor
const { VERTICAL } = Gtk.Orientation
const { CENTER, START } = Gtk.Align

type Bind = [keys: string, action: string]

const sections: { title: string; binds: Bind[] }[] = [
  {
    title: "Apps",
    binds: [
      ["Super", "Launcher"],
      ["Super + Q", "Terminal"],
      ["Super + Enter", "Dropdown Terminal"],
      ["Super + W", "Browser"],
      ["Super + E", "Files"],
    ],
  },
  {
    title: "Windows",
    binds: [
      ["Super + C", "Close"],
      ["Super + V", "Toggle Float"],
      ["Super + P", "Pseudo Tile"],
      ["Super + J", "Toggle Split"],
      ["Super + Arrows", "Move Focus"],
      ["Super + Drag", "Move Window"],
      ["Super + Right Drag", "Resize Window"],
    ],
  },
  {
    title: "Workspaces",
    binds: [
      ["Super + 1–0", "Switch Workspace"],
      ["Super + Shift + 1–0", "Move Window There"],
      ["Super + Scroll", "Cycle Workspaces"],
      ["Super + Tab", "Overview"],
      ["Super + S", "Scratchpad"],
      ["Super + Shift + S", "Send To Scratchpad"],
    ],
  },
  {
    title: "System",
    binds: [
      ["Super + N", "Control Center"],
      ["Super + R", "Wallpapers"],
      ["Super + G", "Game Mode"],
      ["Super + L", "Lock"],
      ["Super + Esc", "Power Menu"],
      ["Super + M", "Log Out"],
      ["Super + Shift + R", "Reload Config"],
      ["Super + /", "This Cheatsheet"],
    ],
  },
  {
    title: "Capture",
    binds: [
      ["Print", "Screenshot Region"],
      ["Shift + Print", "Screenshot Screen"],
      ["Super + Shift + Print", "Record Region"],
    ],
  },
]

function Keys({ combo }: { combo: string }) {
  return (
    <box spacing={4} halign={START}>
      {combo.split(" + ").map((key) => (
        <label class="cs-key" label={key} />
      ))}
    </box>
  )
}

export default function Cheatsheet() {
  let win: Astal.Window
  let content: Gtk.Box

  const close = () => (win.visible = false)

  function onKey(_e: Gtk.EventControllerKey, keyval: number) {
    if (keyval === Gdk.KEY_Escape) close()
  }

  function onClick(_e: Gtk.GestureClick, _n: number, x: number, y: number) {
    const [, rect] = content.compute_bounds(win)
    if (!rect.contains_point(new Graphene.Point({ x, y }))) {
      close()
      return true
    }
  }

  return (
    <window
      $={(ref) => (win = ref)}
      name="cheatsheet"
      namespace="cheatsheet"
      class="Cheatsheet"
      application={app}
      anchor={TOP | BOTTOM | LEFT | RIGHT}
      exclusivity={Astal.Exclusivity.IGNORE}
      keymode={Astal.Keymode.EXCLUSIVE}
    >
      <Gtk.EventControllerKey onKeyPressed={onKey} />
      <Gtk.GestureClick onPressed={onClick} />
      <box
        $={(ref) => (content = ref)}
        class="cs-content"
        orientation={VERTICAL}
        spacing={22}
        halign={CENTER}
        valign={CENTER}
      >
        <label class="cs-title" xalign={0} label="Keybinds" />
        <box spacing={36}>
          {sections.map((section) => (
            <box orientation={VERTICAL} spacing={10} valign={START}>
              <label class="cs-section" xalign={0} label={section.title} />
              {section.binds.map(([combo, action]) => (
                <box orientation={VERTICAL} spacing={3}>
                  <Keys combo={combo} />
                  <label class="cs-action" xalign={0} label={action} />
                </box>
              ))}
            </box>
          ))}
        </box>
        <label class="cs-hint" label="Esc To Close" />
      </box>
    </window>
  )
}
