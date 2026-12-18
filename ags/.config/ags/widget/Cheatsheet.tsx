import app from "ags/gtk4/app"
import { Astal, Gtk, Gdk } from "ags/gtk4"
import Graphene from "gi://Graphene"

const { TOP, BOTTOM, LEFT, RIGHT } = Astal.WindowAnchor
const { VERTICAL } = Gtk.Orientation
const { CENTER, START } = Gtk.Align

type Bind = [keys: string, action: string]
type Section = { title: string; binds: Bind[] }

const sections: Section[] = [
  {
    title: "Apps",
    binds: [
      ["Super", "Launcher"],
      ["Super + Q", "Terminal"],
      ["Super + Enter", "Dropdown Terminal"],
      ["Super + Shift + Enter", "Relaunch Dropdown"],
      ["Super + W", "Browser"],
      ["Super + E", "Files"],
      ["Super + Shift + N", "Quick Notes"],
    ],
  },
  {
    title: "Windows",
    binds: [
      ["Super + C", "Close"],
      ["Super + F", "Fullscreen"],
      ["Super + Shift + F", "Maximize"],
      ["Super + V", "Toggle Float"],
      ["Super + P", "Pseudo Tile"],
      ["Super + J", "Toggle Split"],
      ["Super + Arrows", "Move Focus"],
      ["Alt + Tab", "Window Switcher"],
      ["Super + Drag", "Move Window"],
      ["Super + Right Drag", "Resize Window"],
      ["Super + Ctrl + R", "Resize Mode (Arrows, Esc)"],
    ],
  },
  {
    title: "Groups",
    binds: [
      ["Super + T", "Make / Dissolve Group"],
      ["Super + Ctrl + ←/→", "Switch Tab"],
      ["Super + Alt + Arrows", "Join Neighbour Group"],
      ["Super + Ctrl + T", "Leave Group"],
    ],
  },
  {
    title: "Workspaces",
    binds: [
      ["Super + 1–0", "Switch Workspace"],
      ["Super + Shift + 1–0", "Move Window There"],
      ["Super + Drag To Bar", "Drop On Workspace"],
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
      ["Super + Shift + W", "Next Wallpaper"],
      ["Super + G", "Game Mode"],
      ["Super + Shift + G", "Screen Shader"],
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
      ["Ctrl + Print", "Annotate Region"],
      ["Super + Ctrl + S", "Annotate Screen (Keeps Popups)"],
      ["Super + Shift + Print", "Record Region (Again To Stop)"],
    ],
  },
  {
    title: "Tools",
    binds: [
      ["Super + Shift + C", "Color Picker"],
      ["Super + Shift + T", "Copy Text (OCR)"],
      ["Media Keys", "Volume, Mute, Play, Skip"],
    ],
  },
]

// Two rows so seven columns still fit on a 1080p screen
const rows: Section[][] = [sections.slice(0, 4), sections.slice(4)]

function Keys({ combo }: { combo: string }) {
  return (
    <box spacing={4} halign={START}>
      {combo.split(" + ").map((key) => (
        <label class="cs-key" label={key} />
      ))}
    </box>
  )
}

function Column({ section }: { section: Section }) {
  return (
    <box orientation={VERTICAL} spacing={10} valign={START} widthRequest={230}>
      <label class="cs-section" xalign={0} label={section.title} />
      {section.binds.map(([combo, action]) => (
        <box orientation={VERTICAL} spacing={3}>
          <Keys combo={combo} />
          <label class="cs-action" xalign={0} label={action} />
        </box>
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
        {rows.map((row) => (
          <box spacing={36}>
            {row.map((section) => (
              <Column section={section} />
            ))}
          </box>
        ))}
        <label class="cs-hint" label="Esc To Close" />
      </box>
    </window>
  )
}
