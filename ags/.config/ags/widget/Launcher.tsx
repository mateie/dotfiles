import app from "ags/gtk4/app"
import { For, createState } from "ags"
import { Astal, Gtk, Gdk } from "ags/gtk4"
import AstalApps from "gi://AstalApps"
import Graphene from "gi://Graphene"

const { TOP, BOTTOM, LEFT, RIGHT } = Astal.WindowAnchor

export default function Launcher() {
  let content: Gtk.Box
  let entry: Gtk.Entry
  let win: Astal.Window

  const apps = new AstalApps.Apps()
  const [list, setList] = createState(new Array<AstalApps.Application>())

  function search(text: string) {
    setList(text === "" ? [] : apps.fuzzy_query(text).slice(0, 8))
  }

  function launch(a?: AstalApps.Application) {
    if (!a) return
    win.visible = false
    a.launch()
  }

  function onKey(_e: Gtk.EventControllerKey, keyval: number, _c: number, mod: number) {
    if (keyval === Gdk.KEY_Escape) {
      win.visible = false
      return
    }
    if (mod === Gdk.ModifierType.ALT_MASK) {
      for (const i of [1, 2, 3, 4, 5, 6, 7, 8, 9] as const) {
        if (keyval === Gdk[`KEY_${i}`]) return launch(list.get()[i - 1])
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
        if (visible) entry.grab_focus()
        else entry.set_text("")
      }}
    >
      <Gtk.EventControllerKey onKeyPressed={onKey} />
      <Gtk.GestureClick onPressed={onClick} />
      <box
        $={(ref) => (content = ref)}
        class="launcher-content"
        valign={Gtk.Align.CENTER}
        halign={Gtk.Align.CENTER}
        orientation={Gtk.Orientation.VERTICAL}
      >
        <entry
          $={(ref) => (entry = ref)}
          placeholderText="search..."
          onNotifyText={({ text }) => search(text)}
          onActivate={() => launch(list.get()[0])}
        />
        <box orientation={Gtk.Orientation.VERTICAL}>
          <For each={list}>
            {(a, index) => (
              <button onClicked={() => launch(a)}>
                <box spacing={10}>
                  <image iconName={a.iconName} pixelSize={24} />
                  <label label={a.name} maxWidthChars={40} ellipsize={3} />
                  <label class="hint" hexpand halign={Gtk.Align.END} label={index((i) => `alt ${i + 1}`)} />
                </box>
              </button>
            )}
          </For>
        </box>
      </box>
    </window>
  )
}