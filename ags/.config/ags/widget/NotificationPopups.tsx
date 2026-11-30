import { Astal, Gtk } from "ags/gtk4"
import GLib from "gi://GLib"
import AstalNotifd from "gi://AstalNotifd"
import { For, createState, onCleanup } from "ags"
import Notification from "./Notification"

export default function NotificationPopups() {
  const notifd = AstalNotifd.get_default()
  const [popups, setPopups] = createState(new Array<AstalNotifd.Notification>())

  const remove = (id: number) => setPopups((ns) => ns.filter((n) => n.id !== id))

  const notified = notifd.connect("notified", (_, id, replaced) => {
    const n = notifd.get_notification(id)
    if (notifd.dontDisturb && n.urgency !== AstalNotifd.Urgency.CRITICAL) return
    if (replaced && popups.get().some((p) => p.id === id)) {
      setPopups((ns) => ns.map((p) => (p.id === id ? n : p)))
    } else {
      setPopups((ns) => [n, ...ns])
    }
    GLib.timeout_add(GLib.PRIORITY_DEFAULT, 5000, () => {
      remove(id)
      return GLib.SOURCE_REMOVE
    })
  })

  const resolved = notifd.connect("resolved", (_, id) => remove(id))

  onCleanup(() => {
    notifd.disconnect(notified)
    notifd.disconnect(resolved)
  })

  return (
    <window
      name="notifications"
      namespace="notifications"
      class="NotificationPopups"
      visible={popups((ns) => ns.length > 0)}
      anchor={Astal.WindowAnchor.TOP | Astal.WindowAnchor.RIGHT}
    >
      <box orientation={Gtk.Orientation.VERTICAL} spacing={8}>
        <For each={popups}>{(n) => <Notification notification={n} />}</For>
      </box>
    </window>
  )
}