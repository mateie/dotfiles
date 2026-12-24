import app from "ags/gtk4/app"
import { For, createState } from "ags"
import { Astal, Gtk, Gdk } from "ags/gtk4"
import { exec, execAsync } from "ags/process"
import { readFile } from "ags/file"
import GLib from "gi://GLib"
import Gio from "gi://Gio"
import AstalApps from "gi://AstalApps"
import Graphene from "gi://Graphene"
import Pango from "gi://Pango"

const { TOP, BOTTOM, LEFT, RIGHT } = Astal.WindowAnchor
const { VERTICAL } = Gtk.Orientation
const MAX = 8
const HOME = GLib.get_home_dir()
const EMOJI_FILE = `${HOME}/.local/share/emoji/emoji.json`
const FILE_SEARCH_DELAY = 120

type Item = {
  icon?: string
  glyph?: string
  image?: string
  title: string
  sub?: string
  run: () => void
}

const prefixes: [string, string][] = [
  ["=", "Calc"],
  [">", "Run"],
  [":", "Clipboard"],
  [";", "Emoji"],
  ["/", "Files"],
  ["?", "Web"],
]

// ---------- calculator ----------

function calc(expr: string): Item[] {
  const e = expr.trim()
  if (!e) return []
  if (!/^[\d\s+\-*/().%^]+$/.test(e)) return []
  try {
    const r = Function(`"use strict"; return (${e.replace(/\^/g, "**")})`)()
    if (typeof r !== "number" || !isFinite(r)) return []
    const s = String(Math.round(r * 1e10) / 1e10)
    return [
      {
        icon: "accessories-calculator-symbolic",
        title: s,
        sub: "Enter To Copy",
        run: () => execAsync(["wl-copy", s]),
      },
    ]
  } catch {
    return []
  }
}

// ---------- clipboard ----------

const CLIP_THUMBS = `${GLib.get_user_cache_dir()}/cliphist-thumbs`
const BINARY_ENTRY = /^\[\[ binary data (.+?) (\w+) (\d+)x(\d+) \]\]$/

function pruneThumbs(keptIds: Set<string>) {
  const folder = GLib.Dir.open(CLIP_THUMBS, 0)
  let fileName: string | null
  while ((fileName = folder.read_name()) !== null) {
    if (!keptIds.has(fileName.split(".")[0])) GLib.unlink(`${CLIP_THUMBS}/${fileName}`)
  }
  folder.close()
}

function clipThumb(id: string, format: string) {
  const thumbPath = `${CLIP_THUMBS}/${id}.${format}`
  if (!GLib.file_test(thumbPath, GLib.FileTest.EXISTS)) {
    exec(["sh", "-c", `cliphist decode ${Number(id)} > '${thumbPath}'`])
  }
  return thumbPath
}

function clipboardItem(line: string): Item {
  const [id, ...rest] = line.split("\t")
  const content = rest.join("\t")
  const copy = () => execAsync(["sh", "-c", `cliphist decode ${Number(id)} | wl-copy`])
  const binary = content.match(BINARY_ENTRY)
  if (binary) {
    const [, size, format, width, height] = binary
    return {
      image: clipThumb(id, format),
      title: `Image ${width}×${height}`,
      sub: `${format.toUpperCase()} · ${size}`,
      run: copy,
    }
  }
  return {
    icon: "edit-paste-symbolic",
    title: content.replace(/\s+/g, " ").slice(0, 80),
    sub: "Enter To Copy",
    run: copy,
  }
}

function clipboard(search: string): Item[] {
  try {
    GLib.mkdir_with_parents(CLIP_THUMBS, 0o700)
    const lines = exec(["cliphist", "list"]).split("\n").filter((line) => line.trim())
    pruneThumbs(new Set(lines.map((line) => line.split("\t")[0])))
    const needle = search.toLowerCase()
    const matchesSearch = (line: string) =>
      line.toLowerCase().includes(needle) ||
      (needle !== "" && "image".startsWith(needle) && BINARY_ENTRY.test(line.split("\t")[1] ?? ""))
    return lines.filter(matchesSearch).slice(0, MAX).map(clipboardItem)
  } catch (error) {
    console.error(error)
    return []
  }
}

// ---------- emoji (loaded once, on first use) ----------

type Emoji = {
  emoji: string
  description: string
  aliases?: string[]
  tags?: string[]
}
let emojiCache: Emoji[] | null = null

function loadEmoji(): Emoji[] {
  if (emojiCache) return emojiCache
  try {
    emojiCache = JSON.parse(readFile(EMOJI_FILE))
  } catch {
    emojiCache = []
  }
  return emojiCache!
}

function emoji(q: string): Item[] {
  const list = loadEmoji()
  if (list.length === 0) {
    return [
      {
        icon: "dialog-warning-symbolic",
        title: "Emoji List Missing",
        sub: `Download It To ${EMOJI_FILE}`,
        run: () => {},
      },
    ]
  }
  const query = q.toLowerCase()
  const matches = query
    ? list.filter(
        (e) =>
          e.description.toLowerCase().includes(query) ||
          e.aliases?.some((a) => a.includes(query)) ||
          e.tags?.some((t) => t.includes(query)),
      )
    : list
  return matches.slice(0, MAX).map((e) => ({
    glyph: e.emoji,
    title: e.description.replace(/\b\w/g, (ch) => ch.toUpperCase()),
    sub: e.aliases?.length ? `:${e.aliases[0]}:` : undefined,
    run: () => execAsync(["wl-copy", e.emoji]),
  }))
}

function fileIcon(path: string, isFolder: boolean) {
  if (isFolder) return "folder-symbolic"
  const [contentType] = Gio.content_type_guess(path, null)
  return Gio.content_type_get_generic_icon_name(contentType) ?? "text-x-generic-symbolic"
}

function fileItem(line: string): Item {
  const isFolder = line.endsWith("/")
  const path = isFolder ? line.slice(0, -1) : line
  const name = GLib.path_get_basename(path)
  const folder = GLib.path_get_dirname(path).replace(HOME, "~")
  return {
    icon: fileIcon(path, isFolder),
    title: name,
    sub: folder,
    run: () => execAsync(["xdg-open", path]),
  }
}

function rankFiles(lines: string[], search: string) {
  const needle = search.toLowerCase()
  const score = (line: string) => {
    const path = line.replace(/\/$/, "")
    const name = GLib.path_get_basename(path).toLowerCase()
    const depth = path.split("/").length * 3
    if (name === needle) return depth
    if (name.startsWith(needle)) return depth + 2
    return depth + 6
  }
  return lines.sort((first, second) => score(first) - score(second))
}

async function findFiles(search: string): Promise<Item[]> {
  const output = await execAsync([
    "fd",
    "--ignore-case",
    "--fixed-strings",
    "--absolute-path",
    "--exclude",
    "Android",
    "--max-results",
    "500",
    "--",
    search,
    HOME,
  ])
  const lines = output.split("\n").filter((line) => line.trim())
  return rankFiles(lines, search).slice(0, MAX).map(fileItem)
}

// ---------- launcher ----------

export default function Launcher() {
  let content: Gtk.Box
  let entry: Gtk.Entry
  let win: Astal.Window

  const apps = new AstalApps.Apps()
  const [items, setItems] = createState<Item[]>([])
  const [mode, setMode] = createState("Apps")

  const appItem = (a: AstalApps.Application): Item => ({
    icon: a.iconName || "application-x-executable-symbolic",
    title: a.name,
    sub: a.description || undefined,
    run: () => a.launch(),
  })

  let fileSearchTimer: ReturnType<typeof setTimeout> | null = null
  let latestFileSearch = 0

  function searchFiles(search: string) {
    setMode("Files")
    if (!search) {
      return setItems([
        {
          icon: "system-search-symbolic",
          title: "Type To Search Your Home Folder",
          sub: "Enter Opens The File",
          run: () => {},
        },
      ])
    }
    const searchId = ++latestFileSearch
    fileSearchTimer = setTimeout(() => {
      fileSearchTimer = null
      findFiles(search)
        .then((found) => {
          if (searchId !== latestFileSearch) return
          setItems(
            found.length
              ? found
              : [{ icon: "dialog-information-symbolic", title: "No Files Found", run: () => {} }],
          )
        })
        .catch((error) => console.error(error))
    }, FILE_SEARCH_DELAY)
  }

  function query(text: string) {
    if (fileSearchTimer) {
      clearTimeout(fileSearchTimer)
      fileSearchTimer = null
    }
    latestFileSearch++
    const rest = text.slice(1).trim()
    switch (text.charAt(0)) {
      case "/":
        return searchFiles(rest)
      case "=":
        setMode("Calculator")
        return setItems(calc(rest))
      case ">":
        setMode("Run Command")
        return setItems(
          rest
            ? [
                {
                  icon: "utilities-terminal-symbolic",
                  title: rest,
                  sub: "Enter To Run",
                  run: () => execAsync(["sh", "-c", rest]),
                },
              ]
            : [],
        )
      case ":":
        setMode("Clipboard")
        return setItems(clipboard(rest))
      case ";":
        setMode("Emoji")
        return setItems(emoji(rest))
      case "?":
        setMode("Web Search")
        return setItems(
          rest
            ? [
                {
                  icon: "web-browser-symbolic",
                  title: `Search "${rest}"`,
                  sub: "DuckDuckGo",
                  run: () =>
                    execAsync([
                      "xdg-open",
                      `https://duckduckgo.com/?q=${encodeURIComponent(rest)}`,
                    ]),
                },
              ]
            : [],
        )
      default:
        setMode("Apps")
        if (!text) {
          const top = apps
            .get_list()
            .sort((a, b) => b.frequency - a.frequency)
            .slice(0, MAX)
          return setItems(top.map(appItem))
        }
        return setItems(apps.fuzzy_query(text).slice(0, MAX).map(appItem))
    }
  }

  function run(item?: Item) {
    if (!item) return
    win.visible = false
    item.run()
  }

  function onKey(
    _e: Gtk.EventControllerKey,
    keyval: number,
    _c: number,
    mod: number,
  ) {
    if (keyval === Gdk.KEY_Escape) {
      win.visible = false
      return
    }
    if (mod === Gdk.ModifierType.ALT_MASK) {
      for (const i of [1, 2, 3, 4, 5, 6, 7, 8, 9] as const) {
        if (keyval === Gdk[`KEY_${i}`]) return run(items.get()[i - 1])
      }
    }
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
      name="launcher"
      namespace="launcher"
      class="Launcher"
      application={app}
      anchor={TOP | BOTTOM | LEFT | RIGHT}
      exclusivity={Astal.Exclusivity.IGNORE}
      keymode={Astal.Keymode.EXCLUSIVE}
      onNotifyVisible={({ visible }) => {
        if (visible) {
          entry.set_text("")
          query("")
          entry.grab_focus()
        }
      }}
    >
      <Gtk.EventControllerKey onKeyPressed={onKey} />
      <Gtk.GestureClick onPressed={onClick} />
      <box
        $={(ref) => (content = ref)}
        class="launcher-content"
        valign={Gtk.Align.CENTER}
        halign={Gtk.Align.CENTER}
        orientation={VERTICAL}
        spacing={8}
      >
        <box class="search" spacing={10}>
          <image iconName="system-search-symbolic" />
          <entry
            $={(ref) => (entry = ref)}
            hexpand
            placeholderText="Search Apps..."
            onNotifyText={({ text }) => query(text)}
            onActivate={() => run(items.get()[0])}
          />
          <label class="mode" label={mode} />
        </box>

        <box class="results" orientation={VERTICAL} spacing={2}>
          <For each={items}>
            {(item, index) => (
              <button onClicked={() => run(item)}>
                <box spacing={12}>
                  {item.image ? (
                    <image class="item-thumb" file={item.image} pixelSize={56} />
                  ) : item.glyph ? (
                    <label
                      class="item-glyph"
                      widthChars={2}
                      label={item.glyph}
                    />
                  ) : (
                    <image iconName={item.icon} pixelSize={28} />
                  )}
                  <box orientation={VERTICAL} valign={Gtk.Align.CENTER} hexpand>
                    <label
                      class="item-title"
                      xalign={0}
                      ellipsize={Pango.EllipsizeMode.END}
                      label={item.title}
                    />
                    {item.sub && (
                      <label
                        class="item-sub"
                        xalign={0}
                        ellipsize={Pango.EllipsizeMode.END}
                        label={item.sub}
                      />
                    )}
                  </box>
                  <label
                    class="hint"
                    label={index((i) => (i < 9 ? `Alt ${i + 1}` : ""))}
                  />
                </box>
              </button>
            )}
          </For>
        </box>

        <box class="footer" spacing={14} halign={Gtk.Align.CENTER}>
          {prefixes.map(([p, name]) => (
            <box spacing={4}>
              <label class="key" label={p} />
              <label class="key-name" label={name} />
            </box>
          ))}
        </box>
      </box>
    </window>
  )
}
