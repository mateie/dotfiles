import app from "ags/gtk4/app"
import { Astal, Gtk, Gdk } from "ags/gtk4"
import { exec, execAsync } from "ags/process"
import GLib from "gi://GLib"
import Graphene from "gi://Graphene"
import Pango from "gi://Pango"
import AstalApps from "gi://AstalApps"

const { VERTICAL, HORIZONTAL } = Gtk.Orientation
const { CENTER } = Gtk.Align
const SCALE = 0.17
const WORKSPACES = 10
const PER_ROW = 5
const DRAG_THRESHOLD = 8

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
  return "application-x-executable"
}

function hypr(what: string): any {
  try {
    return JSON.parse(exec(["hyprctl", what, "-j"]))
  } catch {
    return what === "activeworkspace" || what === "activewindow" ? {} : []
  }
}

const dispatch = (lua: string) => execAsync(["hyprctl", "dispatch", lua])

function clear(box: Gtk.Box) {
  let child = box.get_first_child()
  while (child) {
    const next = child.get_next_sibling()
    box.remove(child)
    child = next
  }
}

export default function Overview() {
  let win: Astal.Window
  let content: Gtk.Box
  let grid: Gtk.Box
  let layer: Gtk.Fixed // ghost tile lives here, above everything
  let cards: { id: number; box: Gtk.Box }[] = []

  function close() {
    win.visible = false
  }

  function cardAt(x: number, y: number) {
    const p = new Graphene.Point({ x, y })
    for (const c of cards) {
      const [ok, rect] = c.box.compute_bounds(win)
      if (ok && rect.contains_point(p)) return c
    }
    return null
  }

  function rebuild() {
    clear(grid)
    cards = []

    const monitors: any[] = hypr("monitors")
    const clients: any[] = hypr("clients")
    const workspaces: any[] = hypr("workspaces")
    const activeWs = hypr("activeworkspace").id
    const activeAddr = hypr("activewindow").address
    const shown = new Set(monitors.map((m) => m.activeWorkspace?.id))

    const monitorFor = (id: number) => {
      const ws = workspaces.find((w) => w.id === id)
      const name = ws?.monitor ?? (id <= PER_ROW ? "DP-4" : "DP-3")
      return monitors.find((m) => m.name === name) ?? monitors[0]
    }

    // ---------- window tile (custom in-surface drag) ----------
    function tile(c: any, fromWs: number, w: number, h: number) {
      const btn = new Gtk.Button({
        cssClasses:
          c.address === activeAddr ? ["ovw-win", "focused"] : ["ovw-win"],
        widthRequest: w,
        heightRequest: h,
        tooltipText: c.title,
      })

      const inner = new Gtk.Box({
        orientation: VERTICAL,
        spacing: 4,
        valign: CENTER,
        halign: CENTER,
      })
      inner.append(
        new Gtk.Image({
          iconName: iconFor(c.class),
          pixelSize: Math.min(
            32,
            Math.max(14, Math.round(Math.min(w, h) * 0.4)),
          ),
        }),
      )
      if (w > 70 && h > 50) {
        inner.append(
          new Gtk.Label({
            cssClasses: ["ovw-win-title"],
            label: c.title || c.class,
            ellipsize: Pango.EllipsizeMode.END,
            maxWidthChars: Math.max(4, Math.floor(w / 8)),
          }),
        )
      }
      btn.set_child(inner)

      btn.connect("clicked", () => {
        close()
        dispatch(`hl.dsp.focus({ window = "address:${c.address}" })`)
      })

      let ghost: Gtk.Picture | null = null
      let origin = { x: 0, y: 0 }
      let start = { x: 0, y: 0 }
      let hovered: Gtk.Box | null = null

      const setHover = (box: Gtk.Box | null) => {
        if (hovered === box) return
        hovered?.remove_css_class("drop-hover")
        box?.add_css_class("drop-hover")
        hovered = box
      }

      const drag = new Gtk.GestureDrag({ button: 1 })

      drag.connect(
        "drag-begin",
        (_g: Gtk.GestureDrag, x: number, y: number) => {
          start = { x, y }
          const [, p] = btn.compute_point(
            win,
            new Graphene.Point({ x: 0, y: 0 }),
          )
          origin = { x: p.x, y: p.y }
        },
      )

      drag.connect(
        "drag-update",
        (g: Gtk.GestureDrag, dx: number, dy: number) => {
          if (!ghost) {
            if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return
            // past the threshold: it's a drag, not a click
            g.set_state(Gtk.EventSequenceState.CLAIMED)
            ghost = Gtk.Picture.new_for_paintable(Gtk.WidgetPaintable.new(btn))
            ghost.add_css_class("ovw-ghost")
            ghost.set_size_request(w, h)
            ghost.canTarget = false
            layer.put(ghost, origin.x, origin.y)
            btn.add_css_class("dragging")
          }
          layer.move(ghost, origin.x + dx, origin.y + dy)
          const target = cardAt(
            origin.x + start.x + dx,
            origin.y + start.y + dy,
          )
          setHover(target && target.id !== fromWs ? target.box : null)
        },
      )

      drag.connect(
        "drag-end",
        (_g: Gtk.GestureDrag, dx: number, dy: number) => {
          if (!ghost) return
          layer.remove(ghost)
          ghost = null
          btn.remove_css_class("dragging")
          setHover(null)

          const target = cardAt(
            origin.x + start.x + dx,
            origin.y + start.y + dy,
          )
          if (!target || target.id === fromWs) return
          dispatch(
            `hl.dsp.window.move({ workspace = ${target.id}, window = "address:${c.address}", follow = false })`,
          ).then(() =>
            GLib.timeout_add(
              GLib.PRIORITY_DEFAULT,
              120,
              () => (rebuild(), GLib.SOURCE_REMOVE),
            ),
          )
        },
      )

      btn.add_controller(drag)
      return btn
    }

    // ---------- workspace card ----------
    function card(id: number) {
      const mon = monitorFor(id)
      const mw = mon?.width ?? 1920
      const mh = mon?.height ?? 1080
      const mx = mon?.x ?? 0
      const my = mon?.y ?? 0

      const wins = clients
        .filter((c) => c.mapped && !c.hidden && c.workspace.id === id)
        .sort((a, b) => Number(a.floating) - Number(b.floating))

      const classes = ["ovw-card"]
      if (id === activeWs) classes.push("active")
      else if (shown.has(id)) classes.push("shown")

      const box = new Gtk.Box({
        orientation: VERTICAL,
        spacing: 6,
        cssClasses: classes,
      })

      const header = new Gtk.Box({ orientation: HORIZONTAL, spacing: 8 })
      header.append(
        new Gtk.Label({
          cssClasses: ["ovw-num"],
          label: String(id).padStart(2, "0"),
          xalign: 0,
          hexpand: true,
        }),
      )
      header.append(
        new Gtk.Label({
          cssClasses: ["ovw-count"],
          label: wins.length
            ? `${wins.length} ${wins.length === 1 ? "Window" : "Windows"}`
            : "Empty",
          valign: CENTER,
        }),
      )
      box.append(header)

      const frame = new Gtk.Fixed({
        cssClasses: ["ovw-frame"],
        widthRequest: Math.round(mw * SCALE),
        heightRequest: Math.round(mh * SCALE),
        overflow: Gtk.Overflow.HIDDEN,
      })
      for (const c of wins) {
        const w = Math.max(20, Math.round(c.size[0] * SCALE))
        const h = Math.max(20, Math.round(c.size[1] * SCALE))
        const x = Math.max(0, Math.round((c.at[0] - mx) * SCALE))
        const y = Math.max(0, Math.round((c.at[1] - my) * SCALE))
        frame.put(tile(c, id, w, h), x, y)
      }
      box.append(frame)

      const click = new Gtk.GestureClick()
      click.connect("released", () => {
        close()
        dispatch(`hl.dsp.focus({ workspace = ${id} })`)
      })
      box.add_controller(click)

      cards.push({ id, box })
      return box
    }

    for (let first = 1; first <= WORKSPACES; first += PER_ROW) {
      const row = new Gtk.Box({
        orientation: HORIZONTAL,
        spacing: 14,
        halign: CENTER,
      })
      for (let id = first; id < first + PER_ROW && id <= WORKSPACES; id++)
        row.append(card(id))
      grid.append(row)
    }
  }

  function onKey(_e: Gtk.EventControllerKey, keyval: number) {
    if (keyval === Gdk.KEY_Escape) return close()
    const keys = [
      Gdk.KEY_1,
      Gdk.KEY_2,
      Gdk.KEY_3,
      Gdk.KEY_4,
      Gdk.KEY_5,
      Gdk.KEY_6,
      Gdk.KEY_7,
      Gdk.KEY_8,
      Gdk.KEY_9,
      Gdk.KEY_0,
    ]
    const i = keys.indexOf(keyval)
    if (i >= 0) {
      close()
      dispatch(`hl.dsp.focus({ workspace = ${i + 1} })`)
    }
  }

  function onClick(_e: Gtk.GestureClick, _n: number, x: number, y: number) {
    const [, rect] = content.compute_bounds(win)
    if (!rect.contains_point(new Graphene.Point({ x, y }))) close()
  }

  const { TOP, BOTTOM, LEFT, RIGHT } = Astal.WindowAnchor

  return (
    <window
      $={(self) => (win = self)}
      name="overview"
      namespace="overview"
      class="Overview"
      application={app}
      layer={Astal.Layer.OVERLAY}
      anchor={TOP | BOTTOM | LEFT | RIGHT}
      exclusivity={Astal.Exclusivity.IGNORE}
      keymode={Astal.Keymode.EXCLUSIVE}
      onNotifyVisible={({ visible }) => visible && rebuild()}
    >
      <Gtk.EventControllerKey onKeyPressed={onKey} />
      <Gtk.GestureClick onPressed={onClick} />
      <overlay>
        <box
          $={(self) => (content = self)}
          class="ovw"
          orientation={VERTICAL}
          spacing={14}
          halign={CENTER}
          valign={CENTER}
        >
          <label class="ovw-head" xalign={0} label="Workspaces" />
          <box
            $={(self) => (grid = self)}
            orientation={VERTICAL}
            spacing={14}
          />
          <label
            class="ovw-hint"
            label="Click To Switch  /  Drag To Move  /  1–0 To Jump  /  Esc To Close"
          />
        </box>
        <Gtk.Fixed
          $type="overlay"
          $={(self) => (layer = self)}
          canTarget={false}
        />
      </overlay>
    </window>
  )
}
