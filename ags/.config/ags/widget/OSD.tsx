import app from "ags/gtk4/app"
import { Astal, Gtk } from "ags/gtk4"
import { createBinding, createState } from "ags"
import GLib from "gi://GLib"
import AstalWp from "gi://AstalWp"

const HIDE_AFTER_MS = 1500

export default function OSD() {
  const speaker = AstalWp.get_default()!.defaultSpeaker
  const volume = createBinding(speaker, "volume")
  const mute = createBinding(speaker, "mute")
  const [visible, setVisible] = createState(false)

  let timer = 0
  let ready = false

  // Ignore the volume events that fire while AGS starts up
  GLib.timeout_add(GLib.PRIORITY_DEFAULT, 2000, () => {
    ready = true
    return GLib.SOURCE_REMOVE
  })

  function show() {
    if (!ready) return
    setVisible(true)
    if (timer) GLib.source_remove(timer)
    timer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, HIDE_AFTER_MS, () => {
      setVisible(false)
      timer = 0
      return GLib.SOURCE_REMOVE
    })
  }

  speaker.connect("notify::volume", show)
  speaker.connect("notify::mute", show)

  return (
    <window
      name="osd"
      namespace="osd"
      class="OSD"
      application={app}
      visible={visible}
      layer={Astal.Layer.OVERLAY}
      exclusivity={Astal.Exclusivity.IGNORE}
      anchor={Astal.WindowAnchor.BOTTOM}
    >
      <box
        cssClasses={mute((m) => (m ? ["osd", "muted"] : ["osd"]))}
        spacing={14}
      >
        <image
          valign={Gtk.Align.CENTER}
          iconName={createBinding(speaker, "volumeIcon")}
        />
        <Gtk.LevelBar
          class="meter"
          valign={Gtk.Align.CENTER}
          hexpand
          widthRequest={200}
          maxValue={1}
          value={volume}
        />
        <label
          class="osd-value"
          valign={Gtk.Align.CENTER}
          label={mute((m) => (m ? "Muted" : ""))}
          visible={mute}
        />
        <label
          class="osd-value"
          valign={Gtk.Align.CENTER}
          label={volume((v) => `${Math.round(v * 100)}%`)}
          visible={mute((m) => !m)}
        />
      </box>
    </window>
  )
}
