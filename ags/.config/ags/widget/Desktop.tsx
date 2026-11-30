import app from "ags/gtk4/app"
import { Astal, Gtk, Gdk } from "ags/gtk4"
import { createRoot } from "ags"
import { createPoll } from "ags/time"
import GLib from "gi://GLib"

const MAIN_MODEL = "VG248" // ASUS, matched by model so port renames don't matter
const { VERTICAL } = Gtk.Orientation
const { START } = Gtk.Align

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

function DesktopWindow({ gdkmonitor }: { gdkmonitor: Gdk.Monitor }) {
  const now = () => GLib.DateTime.new_now_local()
  const hours = createPoll("", 1000, () => now().format("%H")!)
  const minutes = createPoll("", 1000, () => now().format("%M")!)
  const date = createPoll("", 60000, () => now().format("%A, %B %-d")!)
  const quote = createPoll(
    QUOTES[0],
    60000,
    () => QUOTES[now().get_hour() % QUOTES.length],
  )
  const { BOTTOM, LEFT } = Astal.WindowAnchor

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

export default function Desktop() {
  let dispose: (() => void) | null = null

  const build = () => {
    dispose?.()
    dispose = null
    const mon = app
      .get_monitors()
      .find((m) => `${m.model} ${m.description}`.includes(MAIN_MODEL))
    if (!mon) return
    createRoot((d) => {
      dispose = d
      DesktopWindow({ gdkmonitor: mon })
    })
  }

  build()
  app.connect("notify::monitors", build)
}
