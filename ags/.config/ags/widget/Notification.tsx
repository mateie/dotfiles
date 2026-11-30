import Gtk from "gi://Gtk?version=4.0"
import GLib from "gi://GLib"
import Pango from "gi://Pango"
import AstalNotifd from "gi://AstalNotifd"

function time(t: number) {
  return GLib.DateTime.new_from_unix_local(t).format("%H:%M")!
}

function urgency(n: AstalNotifd.Notification) {
  const { LOW, CRITICAL } = AstalNotifd.Urgency
  if (n.urgency === LOW) return "low"
  if (n.urgency === CRITICAL) return "critical"
  return "normal"
}

export default function Notification({ notification: n }: { notification: AstalNotifd.Notification }) {
  return (
    <box widthRequest={360} class={`Notification ${urgency(n)}`} orientation={Gtk.Orientation.VERTICAL}>
      <box class="header">
        <label class="app-name" halign={Gtk.Align.START} ellipsize={Pango.EllipsizeMode.END} label={n.appName || "Unknown"} />
        <label class="time" hexpand halign={Gtk.Align.END} label={time(n.time)} />
        <button onClicked={() => n.dismiss()}>
          <image iconName="window-close-symbolic" />
        </button>
      </box>
      <label class="summary" halign={Gtk.Align.START} xalign={0} ellipsize={Pango.EllipsizeMode.END} label={n.summary} />
      {n.body && (
        <label class="body" wrap useMarkup halign={Gtk.Align.START} xalign={0} label={n.body} />
      )}
      {n.actions.length > 0 && (
        <box class="actions">
          {n.actions.map(({ label, id }) => (
            <button hexpand onClicked={() => n.invoke(id)}>
              <label label={label} hexpand />
            </button>
          ))}
        </box>
      )}
    </box>
  )
}