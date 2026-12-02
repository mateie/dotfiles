import app from "ags/gtk4/app"
import { Astal, Gtk, Gdk } from "ags/gtk4"
import { For, With, createBinding, createState, onCleanup } from "ags"
import { createPoll } from "ags/time"
import { exec, execAsync, createSubprocess } from "ags/process"
import { readFile } from "ags/file"
import GLib from "gi://GLib"
import Pango from "gi://Pango"
import AstalHyprland from "gi://AstalHyprland"
import AstalWp from "gi://AstalWp"
import AstalTray from "gi://AstalTray"
import AstalMpris from "gi://AstalMpris"
import AstalNotifd from "gi://AstalNotifd"
import AstalApps from "gi://AstalApps"
import Clock from "./Clock"
import ServersChip from "./Servers"
import ForgejoChip from "./Forgejo"

const { VERTICAL } = Gtk.Orientation
const { CENTER } = Gtk.Align
const HOT = 80
const PERSISTENT_WORKSPACES = 5
const FOCUS_MIN = 25
const BREAK_MIN = 5
const MEDIA_HIDE_DELAY = 400 // ms the media popup stays open after the mouse leaves

// Nerd Font glyphs (verified against nerd-fonts glyphnames.json)
const G = {
  cpu: "\u{f2db}", // fa-microchip
  temp: "\u{f2c9}", // fa-thermometer_half
  ram: "\u{f035b}", // md-memory
  gpu: "\u{f08ae}", // md-expansion_card
  music: "\u{f001}", // fa-music
  left: "\u{f053}", // fa-chevron_left
  right: "\u{f054}", // fa-chevron_right
}

// ---------- audio visualizer (cava) ----------

const CAVA_CONF = `${GLib.get_home_dir()}/.config/cava/bar.conf`
const BLOCKS = ["▁", "▂", "▃", "▄", "▅", "▆", "▇", "█"]
const CAVA_IDLE = "▁".repeat(8) // flat line before cava starts / when silent

const cava = createSubprocess(CAVA_IDLE, ["cava", "-p", CAVA_CONF], (line) => {
  const bars = line
    .split(";")
    .filter((v) => v !== "")
    .map((v) => BLOCKS[Math.min(7, Math.max(0, Number(v) || 0))])
    .join("")
  return bars || CAVA_IDLE
})

// ---------- system stats ----------

let prevCpu: { idle: number; total: number } | null = null
const cpu = createPoll(0, 2000, () => {
  const nums = readFile("/proc/stat")
    .split("\n")[0]
    .trim()
    .split(/\s+/)
    .slice(1, 8)
    .map(Number)
  const idle = nums[3] + nums[4]
  const total = nums.reduce((a, b) => a + b, 0)
  const prev = prevCpu
  prevCpu = { idle, total }
  if (!prev || total <= prev.total) return 0
  return Math.round(100 * (1 - (idle - prev.idle) / (total - prev.total)))
})

const cpuTempPath = (() => {
  try {
    return exec([
      "sh",
      "-c",
      'for d in /sys/class/hwmon/hwmon*; do [ "$(cat $d/name)" = coretemp ] && echo $d/temp1_input && break; done',
    ]).trim()
  } catch {
    return ""
  }
})()

const cpuTemp = createPoll(0, 3000, () =>
  cpuTempPath ? Math.round(Number(readFile(cpuTempPath)) / 1000) : 0,
)

const ram = createPoll({ used: 0, total: 0, frac: 0 }, 3000, () => {
  const info = readFile("/proc/meminfo")
  const get = (key: string) =>
    Number(info.match(new RegExp(`${key}:\\s+(\\d+)`))![1])
  const total = get("MemTotal")
  const used = total - get("MemAvailable")
  return { used: used / 1048576, total: total / 1048576, frac: used / total }
})

type Gpu = { temp: number; util: number; memUsed: number; memTotal: number }
const gpu = createPoll<Gpu>(
  { temp: 0, util: 0, memUsed: 0, memTotal: 0 },
  3000,
  [
    "nvidia-smi",
    "--query-gpu=temperature.gpu,utilization.gpu,memory.used,memory.total",
    "--format=csv,noheader,nounits",
  ],
  (out) => {
    const [temp, util, memUsed, memTotal] = out
      .split(",")
      .map((s) => parseInt(s.trim(), 10) || 0)
    return { temp, util, memUsed: memUsed / 1024, memTotal: memTotal / 1024 }
  },
)

// ---------- network speed ----------

function fmtSpeed(bytesPerSec: number) {
  if (bytesPerSec >= 1048576)
    return `${(bytesPerSec / 1048576).toFixed(1)} MB/s`
  return `${Math.round(bytesPerSec / 1024)} KB/s`
}

let prevNet: { rx: number; tx: number; t: number } | null = null
const net = createPoll({ down: "0 KB/s", up: "0 KB/s" }, 2000, () => {
  let rx = 0
  let tx = 0
  for (const line of readFile("/proc/net/dev").split("\n").slice(2)) {
    const [iface, rest] = line.split(":")
    if (!rest) continue
    if (/^(lo|docker|veth|virbr|br-)/.test(iface.trim())) continue
    const f = rest.trim().split(/\s+/).map(Number)
    rx += f[0]
    tx += f[8]
  }
  const now = GLib.get_monotonic_time() / 1e6
  const prev = prevNet
  prevNet = { rx, tx, t: now }
  if (!prev) return { down: "0 KB/s", up: "0 KB/s" }
  const dt = now - prev.t
  return {
    down: fmtSpeed((rx - prev.rx) / dt),
    up: fmtSpeed((tx - prev.tx) / dt),
  }
})

// ---------- keyboard layout ----------

function shortLayout(name: string) {
  const m = name.match(/\(([^)]+)\)/)
  return (m ? m[1] : name.slice(0, 2)).toUpperCase()
}

const [kbLayout, setKbLayout] = createState(
  (() => {
    try {
      const devices = JSON.parse(exec(["hyprctl", "devices", "-j"]))
      const kb =
        devices.keyboards.find((k: any) => k.main) ?? devices.keyboards[0]
      return shortLayout(kb.active_keymap)
    } catch {
      return "US"
    }
  })(),
)

try {
  AstalHyprland.get_default().connect(
    "keyboard-layout",
    (_h, _kb: string, layout: string) => setKbLayout(shortLayout(layout)),
  )
} catch {}

// ---------- screen recording ----------

const recording = createPoll(
  false,
  1000,
  ["sh", "-c", "pgrep -x wf-recorder >/dev/null && echo 1 || echo 0"],
  (out) => out.trim() === "1",
)

// ---------- focus timer ----------

type Pomo = { running: boolean; left: number; phase: "Focus" | "Break" }
const [pomo, setPomo] = createState<Pomo>({
  running: false,
  left: FOCUS_MIN * 60,
  phase: "Focus",
})

GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 1, () => {
  const s = pomo.get()
  if (!s.running) return GLib.SOURCE_CONTINUE
  if (s.left > 1) {
    setPomo({ ...s, left: s.left - 1 })
  } else {
    const next: Pomo =
      s.phase === "Focus"
        ? { running: true, phase: "Break", left: BREAK_MIN * 60 }
        : { running: true, phase: "Focus", left: FOCUS_MIN * 60 }
    execAsync([
      "notify-send",
      `${next.phase} Time`,
      next.phase === "Break" ? "Take a short break." : "Back to work.",
    ])
    setPomo(next)
  }
  return GLib.SOURCE_CONTINUE
})

const fmtTime = (secs: number) =>
  `${String(Math.floor(secs / 60)).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}`

// ---------- drag a window onto a workspace number ----------
// Hyprland sends: ags request wsdrop <monitor> <x on that monitor> <window address>

const wsButtons = new Map<string, Map<number, Gtk.Widget>>()

function registerWs(connector: string, id: number, btn: Gtk.Widget) {
  if (!wsButtons.has(connector)) wsButtons.set(connector, new Map())
  wsButtons.get(connector)!.set(id, btn)
}

function unregisterWs(connector: string, id: number, btn: Gtk.Widget) {
  const m = wsButtons.get(connector)
  if (m?.get(id) === btn) m.delete(id)
}

app.connect("request", (_app, argv: string[], res: (r: any) => void) => {
  if (argv[0] !== "wsdrop") return
  const [, connector, xs, address] = argv
  const x = Number(xs)

  for (const [id, btn] of wsButtons.get(connector) ?? []) {
    const root = btn.get_root() as Gtk.Widget | null
    if (!root) continue
    const [ok, rect] = btn.compute_bounds(root)
    if (!ok || x < rect.get_x() - 3 || x > rect.get_x() + rect.get_width() + 3)
      continue

    execAsync([
      "hyprctl",
      "dispatch",
      `hl.dsp.window.move({ workspace = ${id}, window = "address:${address}", follow = false })`,
    ])
    btn.add_css_class("dropped")
    GLib.timeout_add(GLib.PRIORITY_DEFAULT, 450, () => {
      btn.remove_css_class("dropped")
      return GLib.SOURCE_REMOVE
    })
    return res("ok")
  }
  res("miss")
})

// ---------- helpers ----------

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

const hotTemp = (t: number) => (t >= HOT ? ["seg", "hot"] : ["seg"])
const fmtTemp = (t: number) => (t ? `${t}°` : "--")

// ---------- widgets: left ----------

function Workspaces({ connector }: { connector: string }) {
  const hypr = AstalHyprland.get_default()
  const existing = createBinding(hypr, "workspaces")
  const focused = createBinding(hypr, "focusedWorkspace")

  const ids = existing((all) => {
    const set = new Set(all.filter((ws) => ws.id > 0).map((ws) => ws.id))
    for (let i = 1; i <= PERSISTENT_WORKSPACES; i++) set.add(i)
    return [...set].sort((a, b) => a - b)
  })

  return (
    <box class="chip workspaces" spacing={3} valign={CENTER}>
      <For each={ids}>
        {(id) => {
          const classes = existing((all) => {
            const ws = all.find((w) => w.id === id)
            return ws && ws.clients.length > 0 ? ["ws", "occupied"] : ["ws"]
          })
          let self: Gtk.Button
          onCleanup(() => unregisterWs(connector, id, self))
          return (
            <button
              $={(ref) => {
                self = ref
                registerWs(connector, id, ref)
              }}
              valign={CENTER}
              cssClasses={focused((f) =>
                f?.id === id ? ["ws", "active"] : classes.get(),
              )}
              onClicked={() =>
                execAsync(
                  `hyprctl dispatch 'hl.dsp.focus({ workspace = ${id} })'`,
                )
              }
            >
              <label label={`${id}`} />
            </button>
          )
        }}
      </For>
    </box>
  )
}

// Cover + always-on visualizer in the bar; hovering opens a popup below with
// the full title, artist, prev / play / next, mute and volume. The bar never resizes.
function Media() {
  const { PLAYING } = AstalMpris.PlaybackStatus
  const player = createBinding(
    AstalMpris.get_default(),
    "players",
  )((ps) => ps[0])
  const speaker = AstalWp.get_default()!.defaultSpeaker

  return (
    <With value={player}>
      {(p) => {
        if (!p) return <box visible={false} />
        const status = createBinding(p, "playbackStatus")

        // Player volume when the player supports it (Spotify does), otherwise system volume
        const playerVol = p.volume >= 0
        const volume = playerVol
          ? createBinding(p, "volume")
          : createBinding(speaker, "volume")
        const setVolume = (v: number) =>
          playerVol ? p.set_volume(v) : speaker.set_volume(v)

        // Mute: system mute for speaker; for players, drop to 0 and remember the level
        let savedVol = 0.5
        const toggleMute = () => {
          if (!playerVol) return speaker.set_mute(!speaker.mute)
          if (p.volume > 0) {
            savedVol = p.volume
            p.set_volume(0)
          } else {
            p.set_volume(savedVol)
          }
        }
        const muteIcon = playerVol
          ? createBinding(
              p,
              "volume",
            )((v) =>
              v > 0
                ? "audio-volume-medium-symbolic"
                : "audio-volume-muted-symbolic",
            )
          : createBinding(speaker, "volumeIcon")

        // hover open / delayed close, shared by the chip and the popup
        let pop: Gtk.Popover | null = null
        let hideTimer = 0
        const cancelHide = () => {
          if (hideTimer) GLib.source_remove(hideTimer)
          hideTimer = 0
        }
        const show = () => {
          cancelHide()
          pop?.popup()
        }
        const scheduleHide = () => {
          cancelHide()
          hideTimer = GLib.timeout_add(
            GLib.PRIORITY_DEFAULT,
            MEDIA_HIDE_DELAY,
            () => {
              hideTimer = 0
              pop?.popdown()
              return GLib.SOURCE_REMOVE
            },
          )
        }
        onCleanup(() => {
          cancelHide()
          pop?.unparent()
        })

        const content = (
          <box
            class="media-pop"
            orientation={VERTICAL}
            spacing={12}
            widthRequest={300}
          >
            <Gtk.EventControllerMotion onEnter={show} onLeave={scheduleHide} />
            <box spacing={12}>
              <image
                class="media-pop-cover"
                valign={CENTER}
                pixelSize={56}
                file={createBinding(p, "coverArt")}
              />
              <box orientation={VERTICAL} valign={CENTER} hexpand spacing={2}>
                <label
                  class="media-pop-title"
                  xalign={0}
                  wrap
                  lines={2}
                  maxWidthChars={26}
                  ellipsize={Pango.EllipsizeMode.END}
                  label={createBinding(p, "title")}
                />
                <label
                  class="media-pop-artist"
                  xalign={0}
                  maxWidthChars={30}
                  ellipsize={Pango.EllipsizeMode.END}
                  label={createBinding(p, "artist")}
                />
              </box>
            </box>
            <box spacing={6} halign={CENTER}>
              <button class="media-btn" onClicked={() => p.previous()}>
                <image iconName="media-skip-backward-symbolic" />
              </button>
              <button class="media-btn play" onClicked={() => p.play_pause()}>
                <image
                  iconName={status((s) =>
                    s === PLAYING
                      ? "media-playback-pause-symbolic"
                      : "media-playback-start-symbolic",
                  )}
                />
              </button>
              <button class="media-btn" onClicked={() => p.next()}>
                <image iconName="media-skip-forward-symbolic" />
              </button>
            </box>
            <box spacing={8}>
              <button
                class="media-btn mute"
                valign={CENTER}
                onClicked={toggleMute}
              >
                <image iconName={muteIcon} />
              </button>
              <slider
                class="media-vol"
                valign={CENTER}
                hexpand
                value={volume}
                onChangeValue={({ value }) => setVolume(value)}
              />
            </box>
          </box>
        ) as Gtk.Widget

        return (
          <box
            class="chip media"
            valign={CENTER}
            $={(self) => {
              pop = new Gtk.Popover({
                autohide: false,
                hasArrow: false,
                position: Gtk.PositionType.BOTTOM,
                child: content,
              })
              pop.add_css_class("media-popover")
              pop.set_parent(self)
            }}
          >
            <Gtk.EventControllerMotion onEnter={show} onLeave={scheduleHide} />

            {/* cover + bars: click to play/pause */}
            <button
              class="media-main"
              valign={CENTER}
              onClicked={() => p.play_pause()}
            >
              <box>
                {/* own box: when the cover re-renders it stays in first place */}
                <box valign={CENTER}>
                  <With value={createBinding(p, "coverArt")}>
                    {(art) =>
                      art ? (
                        <image
                          class="cover"
                          valign={CENTER}
                          file={art}
                          pixelSize={18}
                        />
                      ) : (
                        <label class="glyph" valign={CENTER} label={G.music} />
                      )
                    }
                  </With>
                </box>
                <label class="cava" valign={CENTER} label={cava} />
              </box>
            </button>
          </box>
        )
      }}
    </With>
  )
}

// ---------- widgets: center ----------

function Seg({
  glyph,
  value,
  classes,
}: {
  glyph: string
  value: any
  classes?: any
}) {
  return (
    <box cssClasses={classes ?? ["seg"]} spacing={5} valign={CENTER}>
      <label class="glyph" valign={CENTER} label={glyph} />
      <label class="value" valign={CENTER} label={value} />
    </box>
  )
}

function Row({
  name,
  value,
  level,
}: {
  name: string
  value: any
  level?: any
}) {
  return (
    <box class="sys-row" spacing={10}>
      <label class="sys-name" xalign={0} widthChars={9} label={name} />
      {level !== undefined ? (
        <Gtk.LevelBar
          class="meter"
          valign={CENTER}
          hexpand
          maxValue={1}
          value={level}
        />
      ) : (
        <box hexpand />
      )}
      <label class="sys-value" xalign={1} widthChars={9} label={value} />
    </box>
  )
}

function SystemPopover() {
  return (
    <popover class="sys-popover">
      <box orientation={VERTICAL} spacing={6} widthRequest={300}>
        <label class="sys-head" xalign={0} label="System" />
        <Row
          name="CPU"
          value={cpu((v) => `${v}%`)}
          level={cpu((v) => v / 100)}
        />
        <Row
          name="CPU Temp"
          value={cpuTemp(fmtTemp)}
          level={cpuTemp((t) => t / 100)}
        />
        <Row
          name="RAM"
          value={ram((r) => `${r.used.toFixed(1)} / ${r.total.toFixed(0)}G`)}
          level={ram((r) => r.frac)}
        />
        <Row
          name="GPU"
          value={gpu((g) => `${g.util}%`)}
          level={gpu((g) => g.util / 100)}
        />
        <Row
          name="VRAM"
          value={gpu(
            (g) => `${g.memUsed.toFixed(1)} / ${g.memTotal.toFixed(0)}G`,
          )}
          level={gpu((g) => (g.memTotal ? g.memUsed / g.memTotal : 0))}
        />
        <Row
          name="GPU Temp"
          value={gpu((g) => fmtTemp(g.temp))}
          level={gpu((g) => g.temp / 100)}
        />
        <label class="sys-head" xalign={0} label="Network" />
        <Row name="Download" value={net((n) => n.down)} />
        <Row name="Upload" value={net((n) => n.up)} />
      </box>
    </popover>
  )
}

function CpuChip() {
  return (
    <menubutton class="chip sys" valign={CENTER}>
      <box spacing={10}>
        <Seg glyph={G.cpu} value={cpu((v) => `${v}%`)} />
        <Seg
          glyph={G.temp}
          value={cpuTemp(fmtTemp)}
          classes={cpuTemp(hotTemp)}
        />
      </box>
      <SystemPopover />
    </menubutton>
  )
}

function GpuRamChip() {
  return (
    <menubutton class="chip sys" valign={CENTER}>
      <box spacing={10}>
        <Seg glyph={G.ram} value={ram((r) => `${r.used.toFixed(1)}G`)} />
        <Seg
          glyph={G.gpu}
          value={gpu((g) => fmtTemp(g.temp))}
          classes={gpu((g) => hotTemp(g.temp))}
        />
      </box>
      <SystemPopover />
    </menubutton>
  )
}

function WindowPill() {
  const client = createBinding(AstalHyprland.get_default(), "focusedClient")

  return (
    <box class="chip window" valign={CENTER}>
      <With value={client}>
        {(c) =>
          c ? (
            <box spacing={8}>
              <image
                valign={CENTER}
                pixelSize={16}
                iconName={createBinding(c, "class")(iconFor)}
              />
              <label
                valign={CENTER}
                maxWidthChars={40}
                ellipsize={Pango.EllipsizeMode.END}
                label={createBinding(c, "title")}
              />
            </box>
          ) : (
            <label class="empty" valign={CENTER} label="Desktop" />
          )
        }
      </With>
    </box>
  )
}

// ---------- widgets: right ----------

function Recording() {
  return (
    <button
      class="chip rec"
      valign={CENTER}
      visible={recording}
      onClicked={() => execAsync(["pkill", "-INT", "-x", "wf-recorder"])}
    >
      <box spacing={6}>
        <box class="dot" valign={CENTER} />
        <label valign={CENTER} label="Rec" />
      </box>
    </button>
  )
}

function FocusTimer() {
  return (
    <button
      cssClasses={pomo((s) =>
        s.running
          ? ["chip", "pomo", "running", s.phase.toLowerCase()]
          : ["chip", "pomo"],
      )}
      valign={CENTER}
      onClicked={() => setPomo({ ...pomo.get(), running: !pomo.get().running })}
    >
      <Gtk.GestureClick
        button={3}
        onPressed={() =>
          setPomo({ running: false, left: FOCUS_MIN * 60, phase: "Focus" })
        }
      />
      <box spacing={6}>
        <label class="tag" valign={CENTER} label={pomo((s) => s.phase)} />
        <label
          class="value"
          valign={CENTER}
          label={pomo((s) => fmtTime(s.left))}
        />
      </box>
    </button>
  )
}

function Keyboard() {
  return (
    <box class="chip kb" valign={CENTER}>
      <label valign={CENTER} label={kbLayout} />
    </box>
  )
}

// Collapsed behind a chevron; click to slide the icons out
function Tray() {
  const items = createBinding(AstalTray.get_default(), "items")
  const [open, setOpen] = createState(false)

  const init = (btn: Gtk.MenuButton, item: AstalTray.TrayItem) => {
    btn.menuModel = item.menuModel
    btn.insert_action_group("dbusmenu", item.actionGroup)
    item.connect("notify::action-group", () => {
      btn.insert_action_group("dbusmenu", item.actionGroup)
    })
  }

  return (
    <box class="chip tray" valign={CENTER} visible={items((i) => i.length > 0)}>
      <revealer
        transitionType={Gtk.RevealerTransitionType.SLIDE_LEFT}
        transitionDuration={180}
        revealChild={open}
      >
        <box spacing={2}>
          <For each={items}>
            {(item) => (
              <menubutton valign={CENTER} $={(self) => init(self, item)}>
                <image gicon={createBinding(item, "gicon")} />
              </menubutton>
            )}
          </For>
        </box>
      </revealer>
      <button
        class="tray-toggle"
        valign={CENTER}
        onClicked={() => setOpen(!open.get())}
      >
        <label class="glyph" label={open((o) => (o ? G.right : G.left))} />
      </button>
    </box>
  )
}

function Bell() {
  const notifd = AstalNotifd.get_default()
  const count = createBinding(notifd, "notifications")((n) => n.length)
  const dnd = createBinding(notifd, "dontDisturb")

  return (
    <button
      class="chip icon-chip bell"
      valign={CENTER}
      onClicked={() => execAsync("ags toggle control")}
    >
      <box spacing={5}>
        <image
          iconName={dnd((d) =>
            d
              ? "notifications-disabled-symbolic"
              : "preferences-system-notifications-symbolic",
          )}
        />
        <label
          class="count"
          valign={CENTER}
          visible={count((c) => c > 0)}
          label={count((c) => `${c}`)}
        />
      </box>
    </button>
  )
}

// ---------- bar ----------

export default function Bar({ gdkmonitor }: { gdkmonitor: Gdk.Monitor }) {
  let win: Astal.Window
  const { TOP, LEFT, RIGHT } = Astal.WindowAnchor
  const speaker = AstalWp.get_default()!.defaultSpeaker
  const connector = gdkmonitor.connector ?? ""

  onCleanup(() => win.destroy())

  return (
    <window
      $={(self) => (win = self)}
      visible
      name={`bar-${connector}`}
      namespace="bar"
      class="Bar"
      gdkmonitor={gdkmonitor}
      exclusivity={Astal.Exclusivity.EXCLUSIVE}
      anchor={TOP | LEFT | RIGHT}
      application={app}
    >
      <centerbox class="bar-inner">
        <box $type="start" spacing={6} valign={CENTER}>
          <Workspaces connector={connector} />
          <Media />
        </box>

        <box $type="center" spacing={6} valign={CENTER}>
          <CpuChip />
          <WindowPill />
          <GpuRamChip />
        </box>

        <box $type="end" spacing={6} valign={CENTER}>
          <Recording />
          <ServersChip />
          <ForgejoChip />
          <FocusTimer />
          <Keyboard />
          <Tray />
          <Bell />
          <button
            class="chip icon-chip"
            valign={CENTER}
            onClicked={() => execAsync("ags toggle control")}
          >
            <image iconName={createBinding(speaker, "volumeIcon")} />
          </button>
          <button
            class="chip icon-chip power"
            valign={CENTER}
            onClicked={() => execAsync("ags toggle power")}
          >
            <image iconName="system-shutdown-symbolic" />
          </button>
          <Clock />
        </box>
      </centerbox>
    </window>
  )
}
