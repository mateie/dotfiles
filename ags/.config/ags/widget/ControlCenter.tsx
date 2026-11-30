import app from "ags/gtk4/app"
import { Astal, Gtk, Gdk } from "ags/gtk4"
import { For, With, createBinding } from "ags"
import AstalWp from "gi://AstalWp"
import AstalMpris from "gi://AstalMpris"
import AstalNotifd from "gi://AstalNotifd"
import Notification from "./Notification"

const { VERTICAL } = Gtk.Orientation

function VolumeRow({ endpoint }: { endpoint: AstalWp.Endpoint }) {
  return (
    <box class="row" spacing={8}>
      <button onClicked={() => endpoint.set_mute(!endpoint.mute)}>
        <image iconName={createBinding(endpoint, "volumeIcon")} />
      </button>
      <slider
        hexpand
        value={createBinding(endpoint, "volume")}
        onChangeValue={({ value }) => endpoint.set_volume(value)}
      />
    </box>
  )
}

function Media() {
  const { PLAYING } = AstalMpris.PlaybackStatus
  const player = createBinding(AstalMpris.get_default(), "players")((ps) => ps[0])

  return (
    <With value={player}>
      {(p) =>
        p && (
          <box class="media" orientation={VERTICAL} spacing={4}>
            <label class="title" xalign={0} ellipsize={3} label={createBinding(p, "title")} />
            <label class="artist" xalign={0} ellipsize={3} label={createBinding(p, "artist")} />
            <box halign={Gtk.Align.CENTER} spacing={4}>
              <button onClicked={() => p.previous()}>
                <image iconName="media-skip-backward-symbolic" />
              </button>
              <button onClicked={() => p.play_pause()}>
                <image
                  iconName={createBinding(p, "playbackStatus")((s) =>
                    s === PLAYING ? "media-playback-pause-symbolic" : "media-playback-start-symbolic",
                  )}
                />
              </button>
              <button onClicked={() => p.next()}>
                <image iconName="media-skip-forward-symbolic" />
              </button>
            </box>
          </box>
        )
      }
    </With>
  )
}

export default function ControlCenter() {
  let win: Astal.Window
  const { TOP, RIGHT } = Astal.WindowAnchor
  const wp = AstalWp.get_default()!
  const notifd = AstalNotifd.get_default()
  const dnd = createBinding(notifd, "dontDisturb")
  const notifs = createBinding(notifd, "notifications")

  return (
    <window
      $={(ref) => (win = ref)}
      name="control"
      namespace="control"
      class="ControlCenter"
      application={app}
      anchor={TOP | RIGHT}
      keymode={Astal.Keymode.ON_DEMAND}
    >
      <Gtk.EventControllerKey
        onKeyPressed={(_e, keyval) => {
          if (keyval === Gdk.KEY_Escape) win.visible = false
        }}
      />
      <box class="cc" orientation={VERTICAL} spacing={10} widthRequest={380}>
        <VolumeRow endpoint={wp.defaultSpeaker} />
        <VolumeRow endpoint={wp.defaultMicrophone} />
        <Media />
        <box spacing={8}>
          <button
            hexpand
            cssClasses={dnd((d) => (d ? ["toggle", "on"] : ["toggle"]))}
            onClicked={() => notifd.set_dont_disturb(!notifd.dontDisturb)}
          >
            <label label="do not disturb" />
          </button>
          <button class="toggle" onClicked={() => notifd.notifications.forEach((n) => n.dismiss())}>
            <label label="clear" />
          </button>
        </box>
        <Gtk.ScrolledWindow
          hscrollbarPolicy={Gtk.PolicyType.NEVER}
          propagateNaturalHeight
          maxContentHeight={420}
        >
          <box orientation={VERTICAL} spacing={6}>
            <For each={notifs}>{(n) => <Notification notification={n} />}</For>
          </box>
        </Gtk.ScrolledWindow>
      </box>
    </window>
  )
}