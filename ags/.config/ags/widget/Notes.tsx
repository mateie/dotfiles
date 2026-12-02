import app from "ags/gtk4/app"
import { Astal, Gtk, Gdk } from "ags/gtk4"
import { readFile, writeFile } from "ags/file"
import GLib from "gi://GLib"

const DIR = `${GLib.get_home_dir()}/Documents/notes`
const FILE = `${DIR}/quick.md`
const { VERTICAL } = Gtk.Orientation
const { TOP, RIGHT } = Astal.WindowAnchor

export default function Notes() {
  let win: Astal.Window
  let view: Gtk.TextView
  let state: Gtk.Label
  let saveTimer = 0
  let loading = false

  const text = () => {
    const buf = view.buffer
    const [start, end] = buf.get_bounds()
    return buf.get_text(start, end, false)
  }

  function load() {
    loading = true
    try {
      view.buffer.set_text(readFile(FILE), -1)
    } catch {
      view.buffer.set_text("", -1)
    }
    loading = false
    state.label = "Saved"
  }

  function save() {
    if (saveTimer) GLib.source_remove(saveTimer)
    saveTimer = 0
    GLib.mkdir_with_parents(DIR, 0o755)
    writeFile(FILE, text())
    state.label = "Saved"
  }

  function onChanged() {
    if (loading) return
    state.label = "Editing…"
    if (saveTimer) GLib.source_remove(saveTimer)
    saveTimer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 600, () => {
      saveTimer = 0
      save()
      return GLib.SOURCE_REMOVE
    })
  }

  return (
    <window
      $={(self) => (win = self)}
      name="notes"
      namespace="notes"
      class="Notes"
      application={app}
      layer={Astal.Layer.OVERLAY}
      anchor={TOP | RIGHT}
      exclusivity={Astal.Exclusivity.IGNORE}
      keymode={Astal.Keymode.EXCLUSIVE}
      marginTop={64}
      marginRight={24}
      onNotifyVisible={({ visible }) => {
        if (visible) {
          load()
          view.grab_focus()
        } else {
          save()
        }
      }}
    >
      <Gtk.EventControllerKey
        onKeyPressed={(_e, keyval) => {
          if (keyval === Gdk.KEY_Escape) win.visible = false
        }}
      />
      <box
        class="notes"
        orientation={VERTICAL}
        spacing={10}
        widthRequest={460}
        heightRequest={540}
      >
        <box>
          <label class="notes-head" xalign={0} hexpand label="Notes" />
          <label
            $={(self) => (state = self)}
            class="notes-state"
            label="Saved"
          />
        </box>
        <Gtk.ScrolledWindow vexpand hscrollbarPolicy={Gtk.PolicyType.NEVER}>
          <Gtk.TextView
            $={(self) => {
              view = self
              self.buffer.connect("changed", onChanged)
            }}
            class="notes-text"
            wrapMode={Gtk.WrapMode.WORD_CHAR}
            monospace
            topMargin={8}
            bottomMargin={8}
            leftMargin={8}
            rightMargin={8}
          />
        </Gtk.ScrolledWindow>
        <label
          class="notes-hint"
          xalign={0}
          label="Esc To Close  /  Autosaves To ~/Documents/notes/quick.md"
        />
      </box>
    </window>
  )
}
