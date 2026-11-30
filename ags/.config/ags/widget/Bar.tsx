import app from "ags/gtk4/app"
import { Astal, Gtk, Gdk } from "ags/gtk4"
import { For, With, createBinding, createState, onCleanup } from "ags"
import { createPoll } from "ags/time"
import { exec, execAsync } from "ags/process"
import { readFile } from "ags/file"
import GLib from "gi://GLib"
import Pango from "gi://Pango"
import AstalHyprland from "gi://AstalHyprland"
import AstalWp from "gi://AstalWp"
import AstalTray from "gi://AstalTray"
import AstalMpris from "gi://AstalMpris"
import AstalNotifd from "gi://AstalNotifd"
import AstalApps from "gi://AstalApps"

const { CENTER, BASELINE_CENTER } = Gtk.Align
const HOT = 80
const PERSISTENT_WORKSPACES = 5
const FOCUS_MIN = 25
const BREAK_MIN = 5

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

const ram = createPoll({ used: 0, frac: 0 }, 3000, () => {
  const info = readFile("/proc/meminfo")
  const get = (key: string) =>
    Number(info.match(new RegExp(`${key}:\\s+(\\d+)`))![1])
  const total = get("MemTotal")
  const used = total - get("MemAvailable")
  return { used: used / 1048576, frac: used / total }
})

const gpuTemp = createPoll(
  0,
  3000,
  [
    "nvidia-smi",
    "--query-gpu=temperature.gpu",
    "--format=csv,noheader,nounits",
  ],
  (out) => parseInt(out.trim(), 10) || 0,
)

// ---------- network speed ----------

function fmtSpeed(bytesPerSec: number) {
  if (bytesPerSec >= 1048576) return `${(bytesPerSec / 1048576).toFixed(1)}M`
  return `${Math.round(bytesPerSec / 1024)}K`
}

let prevNet: { rx: number; tx: number; t: number } | null = null
const net = createPoll({ down: "0K", up: "0K" }, 2000, () => {
  let rx = 0
  let tx = 0
  for (const line of readFile("/proc/net/dev").split("\n").slice(2)) {
    const [iface, rest] = line.split(":")
    if (!rest) continue
    const name = iface.trim()
    if (/^(lo|docker|veth|virbr|br-)/.test(name)) continue
    const f = rest.trim().split(/\s+/).map(Number)
    rx += f[0]
    tx += f[8]
  }
  const now = GLib.get_monotonic_time() / 1e6
  const prev = prevNet
  prevNet = { rx, tx, t: now }
  if (!prev) return { down: "0K", up: "0K" }
  const dt = now - prev.t
  return {
    down: fmtSpeed((rx - prev.rx) / dt),
    up: fmtSpeed((tx - prev.tx) / dt),
  }
})

// ---------- weather (every 30 min, location from IP) ----------

const weather = createPoll(
  "",
  1800000,
  ["curl", "-sf", "wttr.in/?format=%c%t"],
  (out) => out.trim().replace(/\s+/g, " ").replace("+", ""),
)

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

// ---------- widgets: left ----------

function Workspaces() {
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
          return (
            <button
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

function Media() {
  const player = createBinding(
    AstalMpris.get_default(),
    "players",
  )((ps) => ps[0])

  return (
    <With value={player}>
      {(p) =>
        p && (
          <button
            class="chip media"
            valign={CENTER}
            onClicked={() => p.play_pause()}
          >
            <box spacing={8}>
              <image
                class="cover"
                file={createBinding(p, "coverArt")}
                pixelSize={18}
              />
              <label
                valign={BASELINE_CENTER}
                maxWidthChars={24}
                ellipsize={Pango.EllipsizeMode.END}
                label={createBinding(p, "title")}
              />
            </box>
          </button>
        )
      }
    </With>
  )
}

function Weather() {
  return (
    <box
      class="chip weather"
      valign={CENTER}
      visible={weather((w) => w.length > 0)}
    >
      <label valign={CENTER} label={weather} />
    </box>
  )
}

function Network() {
  return (
    <box class="chip net" spacing={10} valign={CENTER}>
      <box spacing={4}>
        <label class="tag" valign={CENTER} label="↓" />
        <label class="value" valign={CENTER} label={net((n) => n.down)} />
      </box>
      <box spacing={4}>
        <label class="tag" valign={CENTER} label="↑" />
        <label class="value" valign={CENTER} label={net((n) => n.up)} />
      </box>
    </box>
  )
}

// ---------- widgets: center ----------

function Meter({
  name,
  value,
  level,
}: {
  name: string
  value: any
  level: any
}) {
  return (
    <box class="chip stat" spacing={7} valign={CENTER}>
      <label class="tag" valign={CENTER} label={name} />
      <Gtk.LevelBar
        class="meter"
        valign={CENTER}
        widthRequest={34}
        maxValue={1}
        value={level}
      />
      <label class="value" valign={CENTER} label={value} />
    </box>
  )
}

function Temp({ name, value }: { name: string; value: any }) {
  return (
    <box
      cssClasses={value((t: number) =>
        t >= HOT ? ["chip", "stat", "hot"] : ["chip", "stat"],
      )}
      spacing={6}
      valign={CENTER}
    >
      <label class="tag" valign={CENTER} label={name} />
      <label
        class="value"
        valign={CENTER}
        label={value((t: number) => (t ? `${t}°` : "--"))}
      />
    </box>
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
                widthChars={38}
                maxWidthChars={38}
                ellipsize={Pango.EllipsizeMode.END}
                label={createBinding(c, "title")}
              />
            </box>
          ) : (
            <label
              class="empty"
              valign={CENTER}
              widthChars={40}
              label="Desktop"
            />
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
        <label valign={CENTER} label="Recording" />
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

function Tray() {
  const items = createBinding(AstalTray.get_default(), "items")

  const init = (btn: Gtk.MenuButton, item: AstalTray.TrayItem) => {
    btn.menuModel = item.menuModel
    btn.insert_action_group("dbusmenu", item.actionGroup)
    item.connect("notify::action-group", () => {
      btn.insert_action_group("dbusmenu", item.actionGroup)
    })
  }

  return (
    <box class="chip tray" valign={CENTER} visible={items((i) => i.length > 0)}>
      <For each={items}>
        {(item) => (
          <menubutton valign={CENTER} $={(self) => init(self, item)}>
            <image gicon={createBinding(item, "gicon")} />
          </menubutton>
        )}
      </For>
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

function Clock() {
  const time = createPoll(
    "",
    1000,
    () => GLib.DateTime.new_now_local().format("%H:%M")!,
  )
  const date = createPoll(
    "",
    60000,
    () => GLib.DateTime.new_now_local().format("%a %d %b")!,
  )

  return (
    <menubutton class="chip clock" valign={CENTER}>
      <box spacing={10}>
        <label class="date" valign={BASELINE_CENTER} label={date} />
        <label class="time" valign={BASELINE_CENTER} label={time} />
      </box>
      <popover>
        <Gtk.Calendar />
      </popover>
    </menubutton>
  )
}

// ---------- bar ----------

export default function Bar({ gdkmonitor }: { gdkmonitor: Gdk.Monitor }) {
  let win: Astal.Window
  const { TOP, LEFT, RIGHT } = Astal.WindowAnchor
  const speaker = AstalWp.get_default()!.defaultSpeaker

  // Destroy this bar when its monitor disconnects, so it isn't moved
  // onto another screen and duplicated
  onCleanup(() => win.destroy())

  return (
    <window
      $={(self) => (win = self)}
      visible
      name={`bar-${gdkmonitor.connector}`}
      namespace="bar"
      class="Bar"
      gdkmonitor={gdkmonitor}
      exclusivity={Astal.Exclusivity.EXCLUSIVE}
      anchor={TOP | LEFT | RIGHT}
      application={app}
    >
      <centerbox class="bar-inner">
        <box $type="start" spacing={6} valign={CENTER}>
          <Workspaces />
          <Media />
          <Weather />
          <Network />
        </box>

        <box $type="center" spacing={6} valign={CENTER}>
          <Meter
            name="CPU"
            value={cpu((v) => `${v}%`)}
            level={cpu((v) => v / 100)}
          />
          <Temp name="Temp" value={cpuTemp} />
          <WindowPill />
          <Meter
            name="RAM"
            value={ram((r) => `${r.used.toFixed(1)}G`)}
            level={ram((r) => r.frac)}
          />
          <Temp name="GPU" value={gpuTemp} />
        </box>

        <box $type="end" spacing={6} valign={CENTER}>
          <Recording />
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
