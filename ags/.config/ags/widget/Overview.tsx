import app from "ags/gtk4/app"
import { Astal, Gtk, Gdk } from "ags/gtk4"
import { exec, execAsync } from "ags/process"
import Graphene from "gi://Graphene"
import Pango from "gi://Pango"
import AstalApps from "gi://AstalApps"

const SCALE = 0.17
const GAP = 3
const MIN_WORKSPACES = 5
const COLUMNS = 5
const { TOP, BOTTOM, LEFT, RIGHT } = Astal.WindowAnchor
const { VERTICAL } = Gtk.Orientation
const { CENTER, START } = Gtk.Align

const apps = new AstalApps.Apps()

function iconFor(cls: string) {
  const theme = Gtk.IconTheme.get_for_display(Gdk.Display.get_default()!)
  for (const name of [cls, cls?.toLowerCase()]) {
    if (name && theme.has_icon(name)) return name
  }
  const match = cls
    ? (apps.exact_query(cls)[0] ?? apps.fuzzy_query(cls)[0])
    : null
  if (match?.iconName && theme.has_icon(match.iconName)) return match.iconName
  return "application-x-executable-symbolic"
}

function hypr<T>(what: string): T {
  return JSON.parse(exec(["hyprctl", what, "-j"]))
}

function windowTile(c: any, w: number, h: number, onClick: () => void) {
  const btn = new Gtk.Button({ tooltipText: c.title || c.class })
  btn.add_css_class("ov-win")
  btn.set_size_request(w, h)

  const box = new Gtk.Box({
    orientation: VERTICAL,
    spacing: 4,
    halign: CENTER,
    valign: CENTER,
  })
  const iconSize = Math.max(16, Math.min(36, Math.floor(Math.min(w, h) * 0.4)))
  box.append(new Gtk.Image({ iconName: iconFor(c.class), pixelSize: iconSize }))

  if (h >= 60 && w >= 70) {
    const title = new Gtk.Label({
      label: c.title || c.class,
      ellipsize: Pango.EllipsizeMode.END,
      maxWidthChars: Math.max(6, Math.floor(w / 8)),
    })
    title.add_css_class("ov-win-title")
    box.append(title)
  }

  btn.set_child(box)
  btn.connect("clicked", onClick)
  return btn
}

export default function Overview() {
  let win: Astal.Window
  let content: Gtk.Box
  let grid: Gtk.Grid

  const close = () => (win.visible = false)

  function goWorkspace(id: number) {
    close()
    execAsync(["hyprctl", "dispatch", `hl.dsp.focus({ workspace = ${id} })`])
  }

  function goWindow(address: string) {
    close()
    execAsync([
      "hyprctl",
      "dispatch",
      `hl.dsp.focus({ window = "address:${address}" })`,
    ])
  }

  function rebuild() {
    let child = grid.get_first_child()
    while (child) {
      const next = child.get_next_sibling()
      grid.remove(child)
      child = next
    }

    let monitors: any[], clients: any[], workspaces: any[], activeId: number
    try {
      monitors = hypr<any[]>("monitors")
      clients = hypr<any[]>("clients")
      workspaces = hypr<any[]>("workspaces")
      activeId = hypr<any>("activeworkspace").id
    } catch (e) {
      console.error("overview: failed to read hyprctl", e)
      return
    }

    const monById = new Map(monitors.map((m) => [m.id, m]))
    const wsMonitor = new Map(workspaces.map((w) => [w.id, w.monitorID]))
    const ids = new Set(workspaces.filter((w) => w.id > 0).map((w) => w.id))
    for (let i = 1; i <= MIN_WORKSPACES; i++) ids.add(i)
    const sorted = [...ids].sort((a, b) => a - b)

    sorted.forEach((id, index) => {
      const mon = monById.get(wsMonitor.get(id)) ?? monitors[0]
      const frameW = Math.round((mon.width / (mon.scale || 1)) * SCALE)
      const frameH = Math.round((mon.height / (mon.scale || 1)) * SCALE)
      const wsClients = clients.filter(
        (c) => c.workspace?.id === id && !c.hidden && c.mapped,
      )
      const isActive = id === activeId

      const cell = new Gtk.Box({ orientation: VERTICAL, spacing: 6 })
      cell.add_css_class("ov-cell")
      if (isActive) cell.add_css_class("active")

      // big number above the screen
      const header = new Gtk.Box({ spacing: 10 })
      const num = new Gtk.Label({
        label: String(id).padStart(2, "0"),
        halign: START,
      })
      num.add_css_class("ov-num")
      header.append(num)
      const count = new Gtk.Label({
        label:
          wsClients.length === 0
            ? "Empty"
            : wsClients.length === 1
              ? "1 Window"
              : `${wsClients.length} Windows`,
        halign: START,
        valign: Gtk.Align.END,
      })
      count.add_css_class("ov-count")
      header.append(count)
      cell.append(header)

      // the screen
      const frame = new Gtk.Fixed()
      frame.set_size_request(frameW, frameH)
      frame.add_css_class("ov-frame")

      const click = new Gtk.GestureClick()
      click.connect("pressed", () => goWorkspace(id))
      frame.add_controller(click)

      for (const c of wsClients) {
        const x = Math.max(0, Math.round((c.at[0] - mon.x) * SCALE)) + GAP
        const y = Math.max(0, Math.round((c.at[1] - mon.y) * SCALE)) + GAP
        const w = Math.max(20, Math.round(c.size[0] * SCALE) - GAP * 2)
        const h = Math.max(20, Math.round(c.size[1] * SCALE) - GAP * 2)
        frame.put(
          windowTile(c, w, h, () => goWindow(c.address)),
          x,
          y,
        )
      }

      cell.append(frame)

      // red underline under the active screen
      const line = new Gtk.Box()
      line.add_css_class("ov-line")
      cell.append(line)

      grid.attach(cell, index % COLUMNS, Math.floor(index / COLUMNS), 1, 1)
    })
  }

  function onKey(_e: Gtk.EventControllerKey, keyval: number) {
    if (keyval === Gdk.KEY_Escape) return close()
    for (const i of [1, 2, 3, 4, 5, 6, 7, 8, 9] as const) {
      if (keyval === Gdk[`KEY_${i}`]) return goWorkspace(i)
    }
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
      name="overview"
      namespace="overview"
      class="Overview"
      application={app}
      anchor={TOP | BOTTOM | LEFT | RIGHT}
      exclusivity={Astal.Exclusivity.IGNORE}
      keymode={Astal.Keymode.EXCLUSIVE}
      onNotifyVisible={({ visible }) => {
        if (visible) rebuild()
      }}
    >
      <Gtk.EventControllerKey onKeyPressed={onKey} />
      <Gtk.GestureClick onPressed={onClick} />
      <box
        $={(ref) => (content = ref)}
        class="ov-content"
        orientation={VERTICAL}
        spacing={22}
        halign={CENTER}
        valign={CENTER}
      >
        <Gtk.Grid
          $={(ref) => (grid = ref)}
          columnSpacing={22}
          rowSpacing={26}
        />
        <label
          class="ov-hint"
          label="Click To Switch   /   1–9 To Jump   /   Esc To Close"
        />
      </box>
    </window>
  )
}
