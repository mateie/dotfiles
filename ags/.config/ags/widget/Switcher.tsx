import app from "ags/gtk4/app"
import { Astal, Gtk, Gdk } from "ags/gtk4"
import { For, createState } from "ags"
import { exec, execAsync } from "ags/process"
import GLib from "gi://GLib"
import Pango from "gi://Pango"
import AstalApps from "gi://AstalApps"

const { VERTICAL } = Gtk.Orientation
const { CENTER } = Gtk.Align

type Client = { address: string; title: string; icon: string; ws: string }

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
  return "application-x-executable"
}

function loadClients(): Client[] {
  try {
    return JSON.parse(exec(["hyprctl", "clients", "-j"]))
      .filter((c: any) => c.mapped && c.workspace.id > 0)
      .sort((a: any, b: any) => a.focusHistoryID - b.focusHistoryID)
      .map((c: any) => ({
        address: c.address,
        title: c.title || c.class,
        icon: iconFor(c.class),
        ws: `Workspace ${c.workspace.id}`,
      }))
  } catch {
    return []
  }
}

export default function Switcher() {
  let win: Astal.Window
  let watcher = 0
  const [clients, setClients] = createState<Client[]>([])
  const [selected, setSelected] = createState(0)

  function stopWatcher() {
    if (watcher) GLib.source_remove(watcher)
    watcher = 0
  }

  function close() {
    stopWatcher()
    win.visible = false
  }

  function commit() {
    const c = clients.get()[selected.get()]
    close()
    if (c)
      execAsync([
        "hyprctl",
        "dispatch",
        `hl.dsp.focus({ window = "address:${c.address}" })`,
      ])
  }

  function move(step: number) {
    const n = clients.get().length
    if (n) setSelected((selected.get() + step + n) % n)
  }

  // Backup for the key-release handler: switch as soon as Alt is no longer held
  function watchAlt() {
    stopWatcher()
    watcher = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 250, () => {
      watcher = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 40, () => {
        const kb = Gdk.Display.get_default()?.get_default_seat()?.get_keyboard()
        const mods = kb?.get_modifier_state() ?? 0
        if (!(mods & Gdk.ModifierType.ALT_MASK)) {
          watcher = 0
          commit()
          return GLib.SOURCE_REMOVE
        }
        return GLib.SOURCE_CONTINUE
      })
      return GLib.SOURCE_REMOVE
    })
  }

  function open(step: number) {
    if (win.visible) return move(step)
    const list = loadClients()
    if (list.length === 0) return
    setClients(list)
    setSelected(list.length === 1 ? 0 : step > 0 ? 1 : list.length - 1)
    win.visible = true
    watchAlt()
  }

  // `ags request switcher next|prev|close`
  app.connect("request", (_app, argv: string[], res: (r: any) => void) => {
    if (argv[0] !== "switcher") return
    if (argv[1] === "prev") open(-1)
    else if (argv[1] === "close") close()
    else open(1)
    res("ok")
  })

  function onKeyPressed(
    _e: Gtk.EventControllerKey,
    keyval: number,
    _c: number,
    mod: number,
  ) {
    switch (keyval) {
      case Gdk.KEY_Escape:
        return close()
      case Gdk.KEY_Return:
      case Gdk.KEY_KP_Enter:
        return commit()
      case Gdk.KEY_Right:
      case Gdk.KEY_Tab:
        return move(mod & Gdk.ModifierType.SHIFT_MASK ? -1 : 1)
      case Gdk.KEY_Left:
      case Gdk.KEY_ISO_Left_Tab:
        return move(-1)
    }
  }

  function onKeyReleased(_e: Gtk.EventControllerKey, keyval: number) {
    if (keyval === Gdk.KEY_Alt_L || keyval === Gdk.KEY_Alt_R) commit()
  }

  return (
    <window
      $={(self) => (win = self)}
      name="switcher"
      namespace="switcher"
      class="Switcher"
      application={app}
      layer={Astal.Layer.OVERLAY}
      exclusivity={Astal.Exclusivity.IGNORE}
      keymode={Astal.Keymode.EXCLUSIVE}
    >
      <Gtk.EventControllerKey
        onKeyPressed={onKeyPressed}
        onKeyReleased={onKeyReleased}
      />
      <box class="switcher" orientation={VERTICAL} spacing={14}>
        <box spacing={10}>
          <label class="sw-head" xalign={0} hexpand label="Windows" />
          <label
            class="sw-count"
            label={selected(
              (s) =>
                `${String(s + 1).padStart(2, "0")} / ${String(clients.get().length).padStart(2, "0")}`,
            )}
          />
        </box>

        <box class="sw-row" spacing={8} halign={CENTER}>
          <For each={clients}>
            {(c, index) => (
              <button
                cssClasses={selected((s) =>
                  s === index.get() ? ["sw-item", "active"] : ["sw-item"],
                )}
                onClicked={() => {
                  setSelected(index.get())
                  commit()
                }}
              >
                <box orientation={VERTICAL} spacing={8} widthRequest={150}>
                  <image
                    class="sw-icon"
                    iconName={c.icon}
                    pixelSize={64}
                    halign={CENTER}
                  />
                  <label
                    class="sw-title"
                    maxWidthChars={18}
                    ellipsize={Pango.EllipsizeMode.END}
                    label={c.title}
                  />
                  <label class="sw-ws" label={c.ws} />
                </box>
              </button>
            )}
          </For>
        </box>

        <label
          class="sw-hint"
          label="Tab To Cycle  /  Release Alt To Switch  /  Esc To Cancel"
        />
      </box>
    </window>
  )
}
