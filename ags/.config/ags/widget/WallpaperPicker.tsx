import app from "ags/gtk4/app"
import { Astal, Gtk, Gdk } from "ags/gtk4"
import { exec, execAsync } from "ags/process"
import GLib from "gi://GLib"
import GdkPixbuf from "gi://GdkPixbuf"
import Graphene from "gi://Graphene"

const HOME = GLib.get_home_dir()
const DIR = `${HOME}/Pictures/Wallpapers`
const SETWALL = `${HOME}/.local/bin/setwall`
const THUMBS = `${HOME}/.cache/wallthumbs`
const COLUMNS = 4
const THUMB_W = 280
const THUMB_H = 158
const VIDEO_EXT = ["mp4", "webm", "mkv", "mov"]
const { TOP, BOTTOM, LEFT, RIGHT } = Astal.WindowAnchor
const { VERTICAL } = Gtk.Orientation
const { CENTER } = Gtk.Align

const isVideo = (path: string) =>
  VIDEO_EXT.some((e) => path.toLowerCase().endsWith(`.${e}`))

function listWallpapers(): string[] {
  const exts = ["png", "jpg", "jpeg", "webp", "gif", ...VIDEO_EXT]
  const args = exts.flatMap((e, i) =>
    i ? ["-o", "-iname", `*.${e}`] : ["-iname", `*.${e}`],
  )
  try {
    return exec([
      "find",
      DIR,
      "-maxdepth",
      "1",
      "-type",
      "f",
      "(",
      ...args,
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
    const cur = exec([SETWALL, "--current"]).trim()
    if (cur) return cur
  } catch {}
  try {
    const m = exec(["awww", "query"]).match(/image:\s*(.+)$/m)
    return m ? m[1].trim() : ""
  } catch {
    return ""
  }
}

// Videos get a cached still frame; images/GIFs are read directly
function stillFor(path: string): string {
  if (!isVideo(path)) return path
  const thumb = `${THUMBS}/${GLib.path_get_basename(path)}.jpg`
  if (!GLib.file_test(thumb, GLib.FileTest.EXISTS)) {
    try {
      exec(["mkdir", "-p", THUMBS])
      exec([
        "ffmpeg",
        "-y",
        "-loglevel",
        "error",
        "-ss",
        "1",
        "-i",
        path,
        "-frames:v",
        "1",
        "-vf",
        "scale=560:-1",
        thumb,
      ])
    } catch {}
  }
  return thumb
}

// Load a small, pre-scaled copy so the thumbnail never asks for the
// wallpaper's full resolution (which is what stretched the grid)
function thumbnail(path: string): Gtk.Widget {
  const source = stillFor(path)
  let pic: Gtk.Widget
  try {
    const [, width, height] = GdkPixbuf.Pixbuf.get_file_info(source)
    const scale = Math.max(
      THUMB_W / (width || THUMB_W),
      THUMB_H / (height || THUMB_H),
    )
    const pixbuf = GdkPixbuf.Pixbuf.new_from_file_at_scale(
      source,
      Math.ceil((width || THUMB_W) * scale),
      Math.ceil((height || THUMB_H) * scale),
      true,
    )
    const p = Gtk.Picture.new_for_paintable(Gdk.Texture.new_for_pixbuf(pixbuf))
    p.set_content_fit(Gtk.ContentFit.COVER)
    p.set_can_shrink(true)
    p.set_size_request(THUMB_W, THUMB_H)
    pic = p
  } catch (e) {
    console.error(`wallpapers: could not load ${path}`, e)
    const fallback = new Gtk.Label({ label: GLib.path_get_basename(path) })
    fallback.set_size_request(THUMB_W, THUMB_H)
    pic = fallback
  }

  if (!isVideo(path) && !path.toLowerCase().endsWith(".gif")) return pic

  // small badge for animated wallpapers
  const overlay = new Gtk.Overlay()
  overlay.set_child(pic)
  const badge = new Gtk.Label({
    label: isVideo(path) ? "VIDEO" : "GIF",
    halign: Gtk.Align.START,
    valign: Gtk.Align.START,
  })
  badge.add_css_class("wp-badge")
  overlay.add_overlay(badge)
  return overlay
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
    // setwall picks awww or mpvpaper, then re-themes (detached: theming reloads AGS css)
    execAsync(["setsid", "-f", SETWALL, path])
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
    countLabel.label =
      files.length === 1 ? "1 Wallpaper" : `${files.length} Wallpapers`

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
              label="Add Images Or Videos To ~/Pictures/Wallpapers"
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
