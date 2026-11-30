import Gtk from "gi://Gtk?version=4.0"
import Gdk from "gi://Gdk?version=4.0"
import GLib from "gi://GLib"
import Pango from "gi://Pango"
import AstalNotifd from "gi://AstalNotifd"

const { VERTICAL } = Gtk.Orientation

function isIcon(icon?: string | null) {
  if (!icon) return false
  return Gtk.IconTheme.get_for_display(Gdk.Display.get_default()!).has_icon(
    icon,
  )
}

function fileExists(path?: string | null) {
  return !!path && GLib.file_test(path, GLib.FileTest.EXISTS)
}

function time(t: number) {
  return GLib.DateTime.new_from_unix_local(t).format("%H:%M")!
}

function urgency(n: AstalNotifd.Notification) {
  const { LOW, CRITICAL } = AstalNotifd.Urgency
  if (n.urgency === LOW) return "low"
  if (n.urgency === CRITICAL) return "critical"
  return "normal"
}

export default function Notification({
  notification: n,
}: {
  notification: AstalNotifd.Notification
}) {
  const appIcon = isIcon(n.appIcon)
    ? n.appIcon
    : isIcon(n.desktopEntry)
      ? n.desktopEntry
      : "dialog-information-symbolic"

  return (
    <box
      widthRequest={370}
      class={`Notification ${urgency(n)}`}
      orientation={VERTICAL}
      spacing={6}
    >
      <box class="header" spacing={8}>
        <image class="app-icon" pixelSize={14} iconName={appIcon} />
        <label
          class="app-name"
          halign={Gtk.Align.START}
          ellipsize={Pango.EllipsizeMode.END}
          label={n.appName || "Notification"}
        />
        <label
          class="time"
          hexpand
          halign={Gtk.Align.END}
          label={time(n.time)}
        />
        <button class="close" onClicked={() => n.dismiss()}>
          <image iconName="window-close-symbolic" />
        </button>
      </box>

      <box class="content" spacing={10}>
        {fileExists(n.image) && (
          <image
            class="image"
            valign={Gtk.Align.START}
            pixelSize={48}
            file={n.image}
          />
        )}
        {!fileExists(n.image) && isIcon(n.image) && (
          <image
            class="image"
            valign={Gtk.Align.START}
            pixelSize={48}
            iconName={n.image}
          />
        )}
        <box orientation={VERTICAL} hexpand spacing={2}>
          <label
            class="summary"
            xalign={0}
            ellipsize={Pango.EllipsizeMode.END}
            label={n.summary}
          />
          {n.body && (
            <label class="body" xalign={0} wrap useMarkup label={n.body} />
          )}
        </box>
      </box>

      {n.actions.length > 0 && (
        <box class="actions" spacing={6}>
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
