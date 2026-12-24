import app from "ags/gtk4/app"
import { Astal, Gtk, Gdk } from "ags/gtk4"
import { For, With, createBinding } from "ags"
import { createPoll } from "ags/time"
import { execAsync } from "ags/process"
import GLib from "gi://GLib"
import Graphene from "gi://Graphene"
import Pango from "gi://Pango"
import AstalWp from "gi://AstalWp"
import AstalMpris from "gi://AstalMpris"
import AstalNotifd from "gi://AstalNotifd"
import Notification from "./Notification"
import { BluetoothToggle, NetworkMenu, WifiToggle, setNetworkMenu } from "./Network"
import { uptime, userName } from "./util"

const { VERTICAL } = Gtk.Orientation
const { CENTER, START, END: ALIGN_END } = Gtk.Align
const { END } = Pango.EllipsizeMode

const SLURP = "slurp -b 0a0a0a99 -c e0112bff"
const NOTIF_HEIGHT = 380
const WALLCYCLE = `${GLib.get_home_dir()}/.local/bin/wallcycle`
const SHUFFLE_FLAG = `${GLib.get_home_dir()}/.local/state/wallcycle/shuffle`
const SETWALL = `${GLib.get_home_dir()}/.local/bin/setwall`
const PER_WORKSPACE_FLAG = `${GLib.get_home_dir()}/.local/state/wallspaces/enabled`

function poll(cmd: string) {
  return createPoll(
    false,
    1500,
    ["sh", "-c", `${cmd} && echo 1 || echo 0`],
    (out) => out.trim() === "1",
  )
}

const nightLight = poll("pgrep -x hyprsunset >/dev/null")
const caffeine = poll("! systemctl --user is-active --quiet hypridle")
const recording = poll("pgrep -x wf-recorder >/dev/null")
const slideshow = poll(`"${WALLCYCLE}" active`)
const shuffle = poll(`[ -f "${SHUFFLE_FLAG}" ]`)
const perWorkspace = poll(`[ -f "${PER_WORKSPACE_FLAG}" ]`)

function Toggle(props: {
  icon: string
  label: string
  active?: any
  onClicked: () => void
}) {
  return (
    <button
      hexpand
      cssClasses={
        props.active
          ? props.active((a: boolean) => (a ? ["qs", "on"] : ["qs"]))
          : ["qs"]
      }
      onClicked={props.onClicked}
    >
      <box spacing={8}>
        <image iconName={props.icon} />
        <label label={props.label} ellipsize={END} />
      </box>
    </button>
  )
}

function SliderRow({
  endpoint,
  label,
}: {
  endpoint: AstalWp.Endpoint
  label: string
}) {
  const volume = createBinding(endpoint, "volume")

  return (
    <box class="slider-row" spacing={10}>
      <button
        class="round"
        valign={CENTER}
        onClicked={() => endpoint.set_mute(!endpoint.mute)}
      >
        <image iconName={createBinding(endpoint, "volumeIcon")} />
      </button>
      <box orientation={VERTICAL} hexpand valign={CENTER} spacing={2}>
        <box>
          <label class="slider-label" xalign={0} hexpand label={label} />
          <label
            class="slider-value"
            label={volume((v) => `${Math.round(v * 100)}%`)}
          />
        </box>
        <slider
          hexpand
          value={volume}
          onChangeValue={({ value }) => endpoint.set_volume(value)}
        />
      </box>
    </box>
  )
}

function MediaCard() {
  const { PLAYING } = AstalMpris.PlaybackStatus
  const player = createBinding(
    AstalMpris.get_default(),
    "players",
  )((ps) => ps[0])

  return (
    <With value={player}>
      {(p) =>
        p && (
          <box class="media-card" spacing={12}>
            <image
              class="cover"
              pixelSize={64}
              file={createBinding(p, "coverArt")}
            />
            <box orientation={VERTICAL} hexpand valign={CENTER} spacing={2}>
              <label
                class="title"
                xalign={0}
                ellipsize={END}
                label={createBinding(p, "title")}
              />
              <label
                class="artist"
                xalign={0}
                ellipsize={END}
                label={createBinding(p, "artist")}
              />
              <box class="controls" spacing={4}>
                <button class="round" onClicked={() => p.previous()}>
                  <image iconName="media-skip-backward-symbolic" />
                </button>
                <button class="round play" onClicked={() => p.play_pause()}>
                  <image
                    iconName={createBinding(
                      p,
                      "playbackStatus",
                    )((s) =>
                      s === PLAYING
                        ? "media-playback-pause-symbolic"
                        : "media-playback-start-symbolic",
                    )}
                  />
                </button>
                <button class="round" onClicked={() => p.next()}>
                  <image iconName="media-skip-forward-symbolic" />
                </button>
              </box>
            </box>
          </box>
        )
      }
    </With>
  )
}

export default function ControlCenter() {
  let win: Astal.Window
  let panel: Gtk.Box
  const { TOP, BOTTOM, LEFT, RIGHT } = Astal.WindowAnchor
  const wp = AstalWp.get_default()!
  const mic = wp.defaultMicrophone
  const notifd = AstalNotifd.get_default()
  const notifs = createBinding(notifd, "notifications")
  const count = notifs((n) => n.length)

  const close = () => (win.visible = false)
  const shot = (cmd: string) => {
    close()
    execAsync(["sh", "-c", `sleep 0.3; ${cmd}`])
  }

  function onClick(_e: Gtk.GestureClick, _n: number, x: number, y: number) {
    const [, rect] = panel.compute_bounds(win)
    if (!rect.contains_point(new Graphene.Point({ x, y }))) {
      close()
      return true
    }
  }

  return (
    <window
      $={(ref) => (win = ref)}
      name="control"
      namespace="control"
      class="ControlCenter"
      application={app}
      anchor={TOP | BOTTOM | LEFT | RIGHT}
      exclusivity={Astal.Exclusivity.NORMAL}
      keymode={Astal.Keymode.ON_DEMAND}
      onNotifyVisible={({ visible }) => {
        if (!visible) setNetworkMenu("")
      }}
    >
      <Gtk.EventControllerKey
        onKeyPressed={(_e, keyval) => {
          if (keyval === Gdk.KEY_Escape) close()
        }}
      />
      <Gtk.GestureClick onPressed={onClick} />
      <box
        $={(ref) => (panel = ref)}
        class="cc"
        orientation={VERTICAL}
        spacing={14}
        widthRequest={400}
        halign={ALIGN_END}
        valign={START}
      >
        {/* header */}
        <box class="cc-header" spacing={12}>
          <centerbox
            class="avatar"
            widthRequest={40}
            heightRequest={40}
            valign={CENTER}
          >
            <label $type="center" label={userName().charAt(0)} />
          </centerbox>
          <box orientation={VERTICAL} valign={CENTER} hexpand>
            <label class="greet" xalign={0} label={userName()} />
            <label class="uptime" xalign={0} label={uptime((u) => `Up ${u}`)} />
          </box>
          <button
            class="round"
            valign={CENTER}
            onClicked={() => {
              close()
              execAsync("loginctl lock-session")
            }}
          >
            <image iconName="system-lock-screen-symbolic" />
          </button>
          <button
            class="round"
            valign={CENTER}
            onClicked={() => {
              close()
              execAsync("ags toggle power")
            }}
          >
            <image iconName="system-shutdown-symbolic" />
          </button>
        </box>

        {/* quick toggles */}
        <box orientation={VERTICAL} spacing={8}>
          <box spacing={8} homogeneous>
            <WifiToggle />
            <BluetoothToggle />
          </box>
          <NetworkMenu />
          <box spacing={8} homogeneous>
            <Toggle
              icon="notifications-disabled-symbolic"
              label="Do Not Disturb"
              active={createBinding(notifd, "dontDisturb")}
              onClicked={() => notifd.set_dont_disturb(!notifd.dontDisturb)}
            />
            <Toggle
              icon="microphone-sensitivity-muted-symbolic"
              label="Mute Mic"
              active={createBinding(mic, "mute")}
              onClicked={() => mic.set_mute(!mic.mute)}
            />
            <Toggle
              icon="night-light-symbolic"
              label="Night Light"
              active={nightLight}
              onClicked={() =>
                execAsync([
                  "sh",
                  "-c",
                  "pkill -x hyprsunset || (hyprsunset -t 4500 >/dev/null 2>&1 &)",
                ])
              }
            />
          </box>
          <box spacing={8} homogeneous>
            <Toggle
              icon="preferences-desktop-screensaver-symbolic"
              label="Caffeine"
              active={caffeine}
              onClicked={() =>
                execAsync([
                  "sh",
                  "-c",
                  "systemctl --user is-active --quiet hypridle && systemctl --user stop hypridle || systemctl --user start hypridle",
                ])
              }
            />
            <Toggle
              icon="media-record-symbolic"
              label="Record"
              active={recording}
              onClicked={() =>
                shot(
                  `pkill -INT -x wf-recorder || wf-recorder -g "$(${SLURP})" -f ~/Videos/Recordings/$(date +%F_%H-%M-%S).mp4`,
                )
              }
            />
            <Toggle
              icon="camera-photo-symbolic"
              label="Screenshot"
              onClicked={() =>
                shot(
                  `grim -g "$(${SLURP})" - | tee ~/Pictures/Screenshots/$(date +%F_%H-%M-%S).png | wl-copy`,
                )
              }
            />
          </box>
          <box spacing={8} homogeneous>
            <Toggle
              icon="media-playlist-repeat-symbolic"
              label="Slideshow"
              active={slideshow}
              onClicked={() => execAsync([WALLCYCLE, "toggle"])}
            />
            <Toggle
              icon="media-playlist-shuffle-symbolic"
              label="Shuffle"
              active={shuffle}
              onClicked={() => execAsync([WALLCYCLE, "shuffle"])}
            />
            <Toggle
              icon="view-grid-symbolic"
              label="Per Workspace"
              active={perWorkspace}
              onClicked={() => execAsync([SETWALL, "--workspaces"])}
            />
            <Toggle
              icon="image-x-generic-symbolic"
              label="Next Wallpaper"
              onClicked={() => execAsync(["setsid", "-f", WALLCYCLE, "next"])}
            />
          </box>
        </box>

        {/* sliders */}
        <box class="card" orientation={VERTICAL} spacing={10}>
          <SliderRow endpoint={wp.defaultSpeaker} label="Volume" />
          <SliderRow endpoint={mic} label="Microphone" />
        </box>

        {/* player: stays put, above notifications */}
        <MediaCard />

        {/* notifications: fixed height, scrolls inside */}
        <box orientation={VERTICAL} spacing={8}>
          <box class="section-header">
            <label
              class="section-title"
              hexpand
              xalign={0}
              label={count((c) =>
                c > 0 ? `Notifications (${c})` : "Notifications",
              )}
            />
            <button
              class="text-btn"
              visible={count((c) => c > 0)}
              onClicked={() => notifd.notifications.forEach((n) => n.dismiss())}
            >
              <label label="Clear All" />
            </button>
          </box>

          <box
            class="notif-area"
            orientation={VERTICAL}
            heightRequest={NOTIF_HEIGHT}
          >
            <label
              class="empty"
              vexpand
              valign={CENTER}
              visible={count((c) => c === 0)}
              label="All Caught Up."
            />
            <Gtk.ScrolledWindow
              vexpand
              visible={count((c) => c > 0)}
              hscrollbarPolicy={Gtk.PolicyType.NEVER}
              vscrollbarPolicy={Gtk.PolicyType.AUTOMATIC}
            >
              <box orientation={VERTICAL} spacing={6} valign={START}>
                <For each={notifs}>
                  {(n) => <Notification notification={n} />}
                </For>
              </box>
            </Gtk.ScrolledWindow>
          </box>
        </box>
      </box>
    </window>
  )
}
