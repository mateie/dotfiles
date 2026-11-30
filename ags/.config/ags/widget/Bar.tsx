import app from "ags/gtk4/app"
import { Astal, Gtk, Gdk } from "ags/gtk4"
import { For, createBinding } from "ags"
import { createPoll } from "ags/time"
import { execAsync } from "ags/process"
import GLib from "gi://GLib"
import AstalHyprland from "gi://AstalHyprland"
import AstalWp from "gi://AstalWp"
import AstalTray from "gi://AstalTray"

function Workspaces() {
  const hypr = AstalHyprland.get_default()
  const workspaces = createBinding(hypr, "workspaces")((all) =>
    all.filter((ws) => ws.id > 0).sort((a, b) => a.id - b.id),
  )
  const focused = createBinding(hypr, "focusedWorkspace")

  return (
    <box class="workspaces">
      <For each={workspaces}>
        {(ws) => (
          <button
            cssClasses={focused((f) => (f?.id === ws.id ? ["ws", "active"] : ["ws"]))}
            onClicked={() =>
              execAsync(`hyprctl dispatch 'hl.dsp.focus({ workspace = ${ws.id} })'`)
            }
          >
            <label label={`${ws.id}`} />
          </button>
        )}
      </For>
    </box>
  )
}

function Clock() {
  const time = createPoll("", 1000, () =>
    GLib.DateTime.new_now_local().format("%a %d  %H:%M")!,
  )

  return (
    <menubutton class="clock">
      <label label={time} />
      <popover>
        <Gtk.Calendar />
      </popover>
    </menubutton>
  )
}

function Tray() {
  const tray = AstalTray.get_default()
  const items = createBinding(tray, "items")

  const init = (btn: Gtk.MenuButton, item: AstalTray.TrayItem) => {
    btn.menuModel = item.menuModel
    btn.insert_action_group("dbusmenu", item.actionGroup)
    item.connect("notify::action-group", () => {
      btn.insert_action_group("dbusmenu", item.actionGroup)
    })
  }

  return (
    <box class="tray">
      <For each={items}>
        {(item) => (
          <menubutton $={(self) => init(self, item)}>
            <image gicon={createBinding(item, "gicon")} />
          </menubutton>
        )}
      </For>
    </box>
  )
}

function Volume() {
  const { defaultSpeaker: speaker } = AstalWp.get_default()!

  return (
    <menubutton class="volume">
      <image iconName={createBinding(speaker, "volumeIcon")} />
      <popover>
        <slider
          widthRequest={220}
          onChangeValue={({ value }) => speaker.set_volume(value)}
          value={createBinding(speaker, "volume")}
        />
      </popover>
    </menubutton>
  )
}

export default function Bar(gdkmonitor: Gdk.Monitor) {
  const { TOP, LEFT, RIGHT } = Astal.WindowAnchor

  return (
    <window
      visible
      name={`bar-${gdkmonitor.connector}`}
      namespace="bar"
      class="Bar"
      gdkmonitor={gdkmonitor}
      exclusivity={Astal.Exclusivity.EXCLUSIVE}
      anchor={TOP | LEFT | RIGHT}
      application={app}
    >
      <centerbox>
        <box $type="start">
          <Workspaces />
        </box>
        <box $type="center">
          <Clock />
        </box>
        <box $type="end">
          <Tray />
          <Volume />
        </box>
      </centerbox>
    </window>
  )
}