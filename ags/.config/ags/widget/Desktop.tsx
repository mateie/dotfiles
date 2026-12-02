import app from "ags/gtk4/app"
import { Astal, Gtk, Gdk } from "ags/gtk4"
import { With, createBinding, createRoot, onCleanup } from "ags"
import { createPoll } from "ags/time"
import { execAsync } from "ags/process"
import GLib from "gi://GLib"
import Pango from "gi://Pango"
import AstalMpris from "gi://AstalMpris"

const MAIN_MODEL = "VG248" // ASUS: every desktop widget lives here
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

// ---------- clock + quote (bottom-left) ----------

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
      <box class="desk desk-panel" orientation={VERTICAL} halign={START}>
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

// ---------- now playing (bottom-right, interactive) ----------

const fmtClock = (secs: number) => {
  const s = Math.max(0, Math.floor(secs || 0))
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
          // AstalMpris position and length are in seconds; setting position seeks
          const pos = createPoll(0, 1000, () => p.position)
          const status = createBinding(p, "playbackStatus")

          const focusPlayer = () =>
            execAsync([
              "hyprctl",
              "dispatch",
              `hl.dsp.focus({ window = "class:${p.identity || "Spotify"}" })`,
            ])

          const onScroll = (
            _c: Gtk.EventControllerScroll,
            _dx: number,
            dy: number,
          ) => {
            if (p.volume >= 0)
              p.volume = Math.max(0, Math.min(1, p.volume - dy * 0.05))
            return true
          }

          return (
            <box class="np desk-panel" spacing={18}>
              <Gtk.EventControllerScroll
                flags={Gtk.EventControllerScrollFlags.VERTICAL}
                onScroll={onScroll}
              />
              <button
                class="np-cover-btn"
                valign={CENTER}
                tooltipText="Open Player"
                onClicked={focusPlayer}
              >
                <image
                  class="np-cover"
                  pixelSize={120}
                  file={createBinding(p, "coverArt")}
                />
              </button>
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
                <slider
                  class="np-seek"
                  hexpand
                  value={pos((x) =>
                    p.length > 0 ? Math.min(1, x / p.length) : 0,
                  )}
                  onChangeValue={({ value }) => {
                    if (p.length > 0) p.position = value * p.length
                  }}
                />
                <box>
                  <label
                    class="np-time"
                    xalign={0}
                    hexpand
                    label={pos((x) => fmtClock(x))}
                  />
                  <label
                    class="np-time"
                    label={pos(() => fmtClock(p.length))}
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

// ---------- synced lyrics (top-right) ----------

type LyricLine = { t: number; text: string }
const LYRICS_UA = "azrael-ags-lyrics (https://git.mutualzz.com)"
const lyricsCache = new Map<string, LyricLine[] | null>() // null = looked up, none found
const pending = new Set<string>()

function parseLrc(lrc: string): LyricLine[] {
  const out: LyricLine[] = []
  for (const raw of lrc.split("\n")) {
    const stamps = [...raw.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)]
    if (!stamps.length) continue
    const text = raw.replace(/\[[^\]]*\]/g, "").trim()
    for (const s of stamps)
      out.push({ t: Number(s[1]) * 60 + Number(s[2]), text })
  }
  return out.sort((a, b) => a.t - b.t)
}

// "Song - Remastered 2011" / "Song (feat. X)" -> "Song", for the fallback search
const cleanTitle = (t: string) => t.replace(/\s*[-–(\[].*$/, "").trim()

// GJS has no URLSearchParams, so build query strings by hand
const qs = (params: Record<string, string>) =>
  Object.entries(params)
    .filter(([, v]) => v !== "")
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join("&")

// curl instead of ags/fetch: -f makes HTTP errors (404) throw, --max-time stops hangs
const getJson = async (url: string) =>
  JSON.parse(
    await execAsync(["curl", "-sfL", "--max-time", "8", "-A", LYRICS_UA, url]),
  )

async function lookupLyrics(
  key: string,
  artist: string,
  title: string,
  album: string,
  length: number,
) {
  if (pending.has(key)) return
  pending.add(key)
  console.log(
    `lyrics: lookup artist="${artist}" title="${title}" album="${album}" len=${Math.round(length)}`,
  )
  try {
    let synced: string | null = null

    try {
      const exact = await getJson(
        `https://lrclib.net/api/get?${qs({
          artist_name: artist,
          track_name: title,
          album_name: album,
          duration: length > 0 ? String(Math.round(length)) : "",
        })}`,
      )
      synced = exact?.syncedLyrics ?? null
    } catch {
      // 404 = no exact match; fall through to search
    }

    if (!synced) {
      const results = (await getJson(
        `https://lrclib.net/api/search?${qs({ track_name: cleanTitle(title), artist_name: artist })}`,
      )) as any[]
      synced = results.find((r) => r.syncedLyrics)?.syncedLyrics ?? null
    }

    const lines = synced ? parseLrc(synced) : null
    lyricsCache.set(key, lines)
    console.log(`lyrics: ${key} -> ${lines ? `${lines.length} lines` : "none"}`)
  } catch (e) {
    console.error("lyrics lookup failed:", e)
  } finally {
    pending.delete(key)
  }
}

function currentIndex(lines: LyricLine[], pos: number) {
  let lo = 0
  let hi = lines.length - 1
  let idx = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (lines[mid].t <= pos + 0.25) {
      idx = mid
      lo = mid + 1
    } else hi = mid - 1
  }
  return idx
}

type LyricsView = {
  show: boolean
  status: string
  prev: string
  cur: string
  next: string
}
const HIDDEN: LyricsView = {
  show: false,
  status: "",
  prev: "",
  cur: "",
  next: "",
}

// Only the active line animates: two labels in a Stack, new text goes into the hidden one
function makeCurrent() {
  const mk = () =>
    new Gtk.Label({
      xalign: 0,
      cssClasses: ["ly-cur"],
      wrap: true,
      lines: 2,
      ellipsize: Pango.EllipsizeMode.END,
      widthChars: 30,
      maxWidthChars: 30,
    })
  const a = mk()
  const b = mk()
  return { a, b }
}

function LyricsWindow({ gdkmonitor }: { gdkmonitor: Gdk.Monitor }) {
  const { PLAYING } = AstalMpris.PlaybackStatus
  const player = createBinding(
    AstalMpris.get_default(),
    "players",
  )((ps) => ps[0])

  return (
    <window
      name="desktop-lyrics"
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
      <With value={player}>
        {(p) => {
          if (!p) return <box />

          const view = createPoll<LyricsView>(HIDDEN, 300, () => {
            const artist = p.artist ?? ""
            const title = p.title ?? ""
            if (!title || p.playbackStatus !== PLAYING) return HIDDEN

            const key = `${artist}|${title}`
            if (!lyricsCache.has(key)) {
              lookupLyrics(key, artist, title, p.album ?? "", p.length)
              return { ...HIDDEN, show: true, status: "Loading Lyrics…" }
            }
            const lines = lyricsCache.get(key)
            if (!lines?.length)
              return { ...HIDDEN, show: true, status: "No Synced Lyrics" }

            const i = currentIndex(lines, p.position)
            const at = (n: number) =>
              n >= 0 && n < lines.length ? lines[n].text || "♪" : ""
            return {
              show: true,
              status: "",
              prev: at(i - 1),
              cur: i >= 0 ? at(i) : "♪",
              next: at(i + 1),
            }
          })

          const setupStack = (stack: Gtk.Stack) => {
            const { a, b } = makeCurrent()
            stack.add_named(a, "a")
            stack.add_named(b, "b")
            let front = a
            let last = ""

            const update = () => {
              const v = view.get()
              if (v.status !== "" || v.cur === last) return
              last = v.cur
              const back = front === a ? b : a
              back.label = v.cur
              stack.visibleChildName = back === a ? "a" : "b"
              front = back
            }

            update()
            onCleanup(view.subscribe(update))
          }

          return (
            <Gtk.Revealer
              transitionType={Gtk.RevealerTransitionType.CROSSFADE}
              transitionDuration={400}
              revealChild={view((v) => v.show)}
            >
              <box
                class="lyrics desk-panel"
                orientation={VERTICAL}
                spacing={6}
                widthRequest={440}
              >
                <label
                  class="ly-status"
                  xalign={0}
                  visible={view((v) => v.status !== "")}
                  label={view((v) => v.status)}
                />
                <box
                  orientation={VERTICAL}
                  spacing={6}
                  visible={view((v) => v.status === "")}
                >
                  <label
                    class="ly-dim"
                    xalign={0}
                    maxWidthChars={44}
                    ellipsize={Pango.EllipsizeMode.END}
                    label={view((v) => v.prev)}
                  />
                  <Gtk.Stack
                    transitionType={Gtk.StackTransitionType.CROSSFADE}
                    transitionDuration={300}
                    vhomogeneous
                    heightRequest={64}
                    valign={CENTER}
                    $={setupStack}
                  />
                  <label
                    class="ly-dim"
                    xalign={0}
                    widthChars={44}
                    maxWidthChars={44}
                    ellipsize={Pango.EllipsizeMode.END}
                    label={view((v) => v.next)}
                  />
                </box>
              </box>
            </Gtk.Revealer>
          )
        }}
      </With>
    </window>
  )
}

// ---------- build / rebuild on monitor changes ----------

export default function Desktop() {
  let dispose: (() => void) | null = null

  const build = () => {
    dispose?.()
    dispose = null
    const main = findMonitor(MAIN_MODEL)
    if (!main) return
    createRoot((d) => {
      dispose = d
      ClockWindow({ gdkmonitor: main })
      NowPlayingWindow({ gdkmonitor: main })
      LyricsWindow({ gdkmonitor: main })
    })
  }

  build()
  app.connect("notify::monitors", build)
}
