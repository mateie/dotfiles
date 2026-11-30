import app from "ags/gtk4/app"
import { Astal, Gtk, Gdk } from "ags/gtk4"
import { exec, execAsync } from "ags/process"
import GLib from "gi://GLib"
import GdkPixbuf from "gi://GdkPixbuf"
import Graphene from "gi://Graphene"

const DIR = `${GLib.get_home_dir()}/Pictures/Wallpapers`
const THEME_BIN = `${GLib.get_home_dir()}/.local/bin/bloodtheme`
const COLUMNS = 4
const THUMB_W = 280
const THUMB_H = 158
const { TOP, BOTTOM, LEFT, RIGHT } = Astal.WindowAnchor
const { VERTICAL } = Gtk.Orientation
const { CENTER } = Gtk.Align

function listWallpapers(): string[] {
  try {
    return exec([
      "find",
      DIR,
      "-maxdepth",
      "1",
      "-type",
      "f",
      "(",
      "-iname",
      "*.png",
      "-o",
      "-iname",
      "*.jpg",
      "-o",
      "-iname",
      "*.jpeg",
      "-o",
      "-iname",
      "*.webp",
      "-o",
      "-iname",
      "*.gif",
      ")",
    ])
      .split("\n")
      .filter(Boolean)
      .sort()
  } catch {
    return []
  }
}

function currentWallpaper(): string {
  try {
    const m = exec(["awww", "query"]).match(/image:\s*(.+)$/m)
    return m ? m[1].trim() : ""
  } catch {
    return ""
  }
}

// Load a small, pre-scaled copy so the thumbnail never asks for the
// wallpaper's full resolution (which is what stretched the grid)
function thumbnail(path: string): Gtk.Widget {
  try {
    // Scale so the image covers the thumbnail box (cropping happens below)
    const [, width, height] = GdkPixbuf.Pixbuf.get_file_info(path)
    const scale = Math.max(
      THUMB_W / (width || THUMB_W),
      THUMB_H / (height || THUMB_H),
    )
    const pixbuf = GdkPixbuf.Pixbuf.new_from_file_at_scale(
      path,
      Math.ceil((width || THUMB_W) * scale),
      Math.ceil((height || THUMB_H) * scale),
      true,
    )
    const pic = Gtk.Picture.new_for_paintable(
      Gdk.Texture.new_for_pixbuf(pixbuf),
    )
    pic.set_content_fit(Gtk.ContentFit.COVER)
    pic.set_can_shrink(true)
    pic.set_size_request(THUMB_W, THUMB_H)
    pic.set_hexpand(false)
    pic.set_vexpand(false)
    return pic
  } catch (e) {
    console.error(`wallpapers: could not load ${path}`, e)
    const fallback = new Gtk.Label({ label: GLib.path_get_basename(path) })
    fallback.set_size_request(THUMB_W, THUMB_H)
    return fallback
  }
}

export default function WallpaperPicker() {
  let win: Astal.Window
  let content: Gtk.Box
  let grid: Gtk.Grid
  let emptyState: Gtk.Box
  let scroller: Gtk.ScrolledWindow
  let countLabel: Gtk.Label

  const close = () => (win.visible = false)

  function apply(path: string) {
    close()
    execAsync([
      "awww",
      "img",
      path,
      "--transition-type",
      "grow",
      "--transition-pos",
      "center",
      "--transition-duration",
      "1.2",
      "--transition-fps",
      "165",
    ])
    // Re-theme the reds once the transition is done. Detached, because
    // bloodtheme restarts AGS (this process) at the end.
    execAsync([
      "setsid",
      "-f",
      "sh",
      "-c",
      'sleep 1.3; exec "$0" "$1"',
      THEME_BIN,
      path,
    ])
  }

  function openFolder() {
    close()
    execAsync(["sh", "-c", `mkdir -p "${DIR}" && xdg-open "${DIR}"`])
  }

  function rebuild() {
    let child = grid.get_first_child()
    while (child) {
      const next = child.get_next_sibling()
      grid.remove(child)
      child = next
    }

    const files = listWallpapers()
    const current = currentWallpaper()

    emptyState.visible = files.length === 0
    scroller.visible = files.length > 0
    countLabel.label = files.length === 1 ? "1 Image" : `${files.length} Images`

    files.forEach((path, i) => {
      const btn = new Gtk.Button({ tooltipText: GLib.path_get_basename(path) })
      btn.add_css_class("wp-thumb")
      if (path === current) btn.add_css_class("active")
      btn.set_halign(CENTER)
      btn.set_valign(CENTER)
      btn.set_child(thumbnail(path))
      btn.connect("clicked", () => apply(path))
      grid.attach(btn, i % COLUMNS, Math.floor(i / COLUMNS), 1, 1)
    })
  }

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
      name="wallpapers"
      namespace="wallpapers"
      class="WallpaperPicker"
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
        class="wp-content"
        orientation={VERTICAL}
        spacing={18}
        halign={CENTER}
        valign={CENTER}
      >
        {/* header */}
        <box spacing={12}>
          <label class="wp-title" valign={Gtk.Align.END} label="Wallpapers" />
          <label
            $={(ref) => (countLabel = ref)}
            class="wp-count"
            valign={Gtk.Align.END}
            hexpand
            xalign={0}
            label=""
          />
          <button class="wp-btn" valign={CENTER} onClicked={openFolder}>
            <label label="Open Folder" />
          </button>
        </box>

        {/* empty state */}
        <box
          $={(ref) => (emptyState = ref)}
          orientation={VERTICAL}
          spacing={16}
        >
          <box spacing={14} halign={CENTER}>
            {[0, 1, 2, 3].map(() => (
              <box
                class="wp-placeholder"
                widthRequest={THUMB_W}
                heightRequest={THUMB_H}
              />
            ))}
          </box>
          <box orientation={VERTICAL} spacing={4} halign={CENTER}>
            <label class="wp-empty-title" label="No Wallpapers Yet" />
            <label
              class="wp-empty-sub"
              label="Add Images To ~/Pictures/Wallpapers"
            />
          </box>
        </box>

        {/* thumbnails */}
        <Gtk.ScrolledWindow
          $={(ref) => (scroller = ref)}
          hscrollbarPolicy={Gtk.PolicyType.NEVER}
          propagateNaturalHeight
          propagateNaturalWidth
          maxContentHeight={720}
        >
          <Gtk.Grid
            $={(ref) => (grid = ref)}
            columnSpacing={14}
            rowSpacing={14}
            halign={Gtk.Align.START}
          />
        </Gtk.ScrolledWindow>

        <label class="wp-hint" label="Click To Apply   /   Esc To Close" />
      </box>
    </window>
  )
}
