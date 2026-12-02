import app from "ags/gtk4/app"
import { Astal, Gtk, Gdk } from "ags/gtk4"
import { With, createBinding, createRoot, onCleanup } from "ags"
import { createPoll } from "ags/time"
import { readFile } from "ags/file"
import GLib from "gi://GLib"
import Pango from "gi://Pango"
import AstalMpris from "gi://AstalMpris"
import { HISTORY, Sample, history, latest, fmtSpeed } from "./Stats"

const ASUS_MODEL = "VG248"
const ACER_MODEL = "SB220Q"
const { VERTICAL } = Gtk.Orientation
const { START, CENTER } = Gtk.Align
const { BOTTOM, LEFT, RIGHT, TOP } = Astal.WindowAnchor

// Public-domain lines (all pre-1929)
const QUOTES: [string, string][] = [
  [
    "Deep into that darkness peering, long I stood there wondering, fearing.",
    "Edgar Allan Poe",
  ],
  ["All that we see or seem is but a dream within a dream.", "Edgar Allan Poe"],
  ["I have been one acquainted with the night.", "Robert Frost"],
  [
    "The heart asks pleasure first, and then, excuse from pain.",
    "Emily Dickinson",
  ],
  ["The night is darkening round me.", "Emily Brontë"],
  ["There is a pleasure in the pathless woods.", "Lord Byron"],
  ["If Winter comes, can Spring be far behind?", "Percy Bysshe Shelley"],
  ["We are such stuff as dreams are made on.", "William Shakespeare"],
  ["Hell is empty and all the devils are here.", "William Shakespeare"],
  ["Beware; for I am fearless, and therefore powerful.", "Mary Shelley"],
]

const findMonitor = (model: string) =>
  app.get_monitors().find((m) => `${m.model} ${m.description}`.includes(model))

// ---------- accent color for the graphs (follows bloodtheme) ----------

let accentCache: { rgb: [number, number, number]; at: number } | null = null
function accentRGB(): [number, number, number] {
  const now = GLib.get_monotonic_time()
  if (accentCache && now - accentCache.at < 5e6) return accentCache.rgb
  let hex = "e0112b"
  try {
    const m = readFile(`${GLib.get_home_dir()}/.config/ags/_accent.scss`).match(
      /\$redHi:\s*#([0-9a-f]{6})/i,
    )
    if (m) hex = m[1]
  } catch {}
  const rgb: [number, number, number] = [0, 2, 4].map(
    (i) => parseInt(hex.slice(i, i + 2), 16) / 255,
  ) as any
  accentCache = { rgb, at: now }
  return rgb
}

// ---------- clock + quote (ASUS, bottom-left) ----------

function ClockWindow({ gdkmonitor }: { gdkmonitor: Gdk.Monitor }) {
  const now = () => GLib.DateTime.new_now_local()
  const hours = createPoll("", 1000, () => now().format("%H")!)
  const minutes = createPoll("", 1000, () => now().format("%M")!)
  const date = createPoll("", 60000, () => now().format("%A, %B %-d")!)
  const quote = createPoll(
    QUOTES[0],
    60000,
    () => QUOTES[now().get_hour() % QUOTES.length],
  )

  // `visible` must come LAST: the layer is fixed when the window is first shown
  return (
    <window
      name="desktop"
      namespace="desktop"
      class="Desktop"
      application={app}
      gdkmonitor={gdkmonitor}
      layer={Astal.Layer.BOTTOM}
      anchor={BOTTOM | LEFT}
      exclusivity={Astal.Exclusivity.IGNORE}
      keymode={Astal.Keymode.NONE}
      marginBottom={56}
      marginLeft={64}
      visible
    >
      <box class="desk" orientation={VERTICAL} halign={START}>
        <box class="desk-time" halign={START}>
          <label class="desk-hh" label={hours} />
          <label class="desk-colon" label=":" />
          <label class="desk-mm" label={minutes} />
        </box>
        <label class="desk-date" xalign={0} label={date} />
        <box class="desk-rule" halign={START} widthRequest={56} />
        <label
          class="desk-quote"
          xalign={0}
          wrap
          maxWidthChars={42}
          label={quote(([text]) => `“${text}”`)}
        />
        <label class="desk-author" xalign={0} label={quote(([, who]) => who)} />
      </box>
    </window>
  )
}

// ---------- now playing (ASUS, bottom-right) ----------

const fmtClock = (us: number) => {
  const s = Math.max(0, Math.floor(us / 1_000_000 || 0))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`
}

function NowPlayingWindow({ gdkmonitor }: { gdkmonitor: Gdk.Monitor }) {
  const { PLAYING } = AstalMpris.PlaybackStatus
  const player = createBinding(
    AstalMpris.get_default(),
    "players",
  )((ps) => ps[0])

  return (
    <window
      name="desktop-np"
      namespace="desktop"
      class="Desktop"
      application={app}
      gdkmonitor={gdkmonitor}
      layer={Astal.Layer.BOTTOM}
      anchor={BOTTOM | RIGHT}
      exclusivity={Astal.Exclusivity.IGNORE}
      keymode={Astal.Keymode.NONE}
      marginBottom={56}
      marginRight={64}
      visible
    >
      <With value={player}>
        {(p) => {
          if (!p) return <box />
          // AstalMpris position is in seconds; length too
          const pos = createPoll(0, 1000, () => p.position)
          const status = createBinding(p, "playbackStatus")

          return (
            <box class="np" spacing={18}>
              <image
                class="np-cover"
                valign={CENTER}
                pixelSize={120}
                file={createBinding(p, "coverArt")}
              />
              <box
                orientation={VERTICAL}
                valign={CENTER}
                spacing={4}
                widthRequest={300}
              >
                <label class="np-label" xalign={0} label="Now Playing" />
                <label
                  class="np-title"
                  xalign={0}
                  wrap
                  lines={2}
                  maxWidthChars={26}
                  ellipsize={Pango.EllipsizeMode.END}
                  label={createBinding(p, "title")}
                />
                <label
                  class="np-artist"
                  xalign={0}
                  maxWidthChars={30}
                  ellipsize={Pango.EllipsizeMode.END}
                  label={createBinding(p, "artist")}
                />
                <levelbar
                  class="np-progress"
                  maxValue={1}
                  value={pos((x) =>
                    p.length > 0 ? Math.min(1, x / p.length) : 0,
                  )}
                />
                <box>
                  <label
                    class="np-time"
                    xalign={0}
                    hexpand
                    label={pos((x) => fmtClock(x * 1_000_000))}
                  />
                  <label
                    class="np-time"
                    label={pos(() => fmtClock(p.length * 1_000_000))}
                  />
                </box>
                <box spacing={6} halign={START}>
                  <button class="np-btn" onClicked={() => p.previous()}>
                    <image iconName="media-skip-backward-symbolic" />
                  </button>
                  <button class="np-btn play" onClicked={() => p.play_pause()}>
                    <image
                      iconName={status((s) =>
                        s === PLAYING
                          ? "media-playback-pause-symbolic"
                          : "media-playback-start-symbolic",
                      )}
                    />
                  </button>
                  <button class="np-btn" onClicked={() => p.next()}>
                    <image iconName="media-skip-forward-symbolic" />
                  </button>
                </box>
              </box>
            </box>
          )
        }}
      </With>
    </window>
  )
}

// ---------- system graphs (Acer, top-right) ----------

function Graph({
  pick,
  secondary,
  top,
}: {
  pick: (s: Sample) => number
  secondary?: (s: Sample) => number
  top: (values: number[]) => number
}) {
  const area = new Gtk.DrawingArea({ contentWidth: 300, contentHeight: 46 })
  area.add_css_class("desk-graph")

  area.set_draw_func((_a, cr, w, h) => {
    const data = history.get()
    const [r, g, b] = accentRGB()
    const main = data.map(pick)
    const second = secondary ? data.map(secondary) : []
    const max = Math.max(1e-6, top([...main, ...second]))
    const step = w / (HISTORY - 1)

    // baseline
    cr.setSourceRGBA(1, 1, 1, 0.08)
    cr.setLineWidth(1)
    cr.moveTo(0, h - 0.5)
    cr.lineTo(w, h - 0.5)
    cr.stroke()

    const line = (values: number[], fill: boolean, alpha: number) => {
      if (values.length < 2) return
      const x0 = w - (values.length - 1) * step
      const y = (v: number) => h - 2 - (Math.min(v, max) / max) * (h - 4)
      cr.moveTo(x0, y(values[0]))
      values.forEach((v, i) => cr.lineTo(x0 + i * step, y(v)))
      if (fill) {
        cr.setSourceRGBA(r, g, b, alpha)
        cr.setLineWidth(1.6)
        cr.strokePreserve()
        cr.lineTo(w, h)
        cr.lineTo(x0, h)
        cr.closePath()
        cr.setSourceRGBA(r, g, b, 0.14)
        cr.fill()
      } else {
        cr.setSourceRGBA(1, 1, 1, alpha)
        cr.setLineWidth(1)
        cr.stroke()
      }
    }

    if (second.length) line(second, false, 0.35)
    line(main, true, 1)
    cr.$dispose()
  })

  const unsub = history.subscribe(() => area.queue_draw())
  onCleanup(unsub)
  return area
}

function Stat({
  name,
  value,
  graph,
}: {
  name: string
  value: any
  graph: Gtk.Widget
}) {
  return (
    <box class="graph-row" orientation={VERTICAL} spacing={4}>
      <box>
        <label class="graph-name" xalign={0} hexpand label={name} />
        <label class="graph-value" label={value} />
      </box>
      {graph}
    </box>
  )
}

function GraphsWindow({ gdkmonitor }: { gdkmonitor: Gdk.Monitor }) {
  const pct = () => 100
  const auto = (v: number[]) => Math.max(1048576, ...v) // net: at least 1 MB/s scale

  return (
    <window
      name="desktop-graphs"
      namespace="desktop"
      class="Desktop"
      application={app}
      gdkmonitor={gdkmonitor}
      layer={Astal.Layer.BOTTOM}
      anchor={TOP | RIGHT}
      exclusivity={Astal.Exclusivity.IGNORE}
      keymode={Astal.Keymode.NONE}
      marginTop={72}
      marginRight={64}
      visible
    >
      <box class="graphs" orientation={VERTICAL} spacing={14}>
        <label class="graphs-head" xalign={0} label="System" />
        <Stat
          name="CPU"
          value={latest((s) => (s ? `${s.cpu}%  ·  ${s.cpuTemp}°` : "--"))}
          graph={Graph({ pick: (s) => s.cpu, top: pct })}
        />
        <Stat
          name="GPU"
          value={latest((s) => (s ? `${s.gpu}%  ·  ${s.gpuTemp}°` : "--"))}
          graph={Graph({ pick: (s) => s.gpu, top: pct })}
        />
        <Stat
          name="RAM"
          value={latest((s) =>
            s ? `${s.ram.toFixed(1)} / ${s.ramTotal.toFixed(0)} GB` : "--",
          )}
          graph={Graph({
            pick: (s) => s.ram,
            top: () => latest.get()?.ramTotal ?? 32,
          })}
        />
        <Stat
          name="Network"
          value={latest((s) =>
            s ? `↓ ${fmtSpeed(s.down)}  ↑ ${fmtSpeed(s.up)}` : "--",
          )}
          graph={Graph({
            pick: (s) => s.down,
            secondary: (s) => s.up,
            top: auto,
          })}
        />
      </box>
    </window>
  )
}

// ---------- build / rebuild on monitor changes ----------

export default function Desktop() {
  let dispose: (() => void) | null = null

  const build = () => {
    dispose?.()
    dispose = null
    const asus = findMonitor(ASUS_MODEL)
    const acer = findMonitor(ACER_MODEL)
    createRoot((d) => {
      dispose = d
      if (asus) {
        ClockWindow({ gdkmonitor: asus })
        NowPlayingWindow({ gdkmonitor: asus })
      }
      if (acer) GraphsWindow({ gdkmonitor: acer })
    })
  }

  build()
  app.connect("notify::monitors", build)
}
