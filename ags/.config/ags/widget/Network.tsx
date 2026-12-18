import { Gtk } from "ags/gtk4"
import { For, With, createBinding, createComputed, createState } from "ags"
import Pango from "gi://Pango"
import AstalNetwork from "gi://AstalNetwork"
import AstalBluetooth from "gi://AstalBluetooth"

const { VERTICAL } = Gtk.Orientation
const { CENTER } = Gtk.Align
const { END } = Pango.EllipsizeMode
const LIST_HEIGHT = 220

type Menu = "" | "wifi" | "bluetooth"

const network = AstalNetwork.get_default()
const bluetooth = AstalBluetooth.get_default()

const [openMenu, setOpenMenu] = createState<Menu>("")
const [shownMenu, setShownMenu] = createState<Menu>("")

function stopDiscovery() {
  const adapter = bluetooth.adapter
  if (adapter?.discovering) {
    try {
      adapter.stop_discovery()
    } catch (error) {
      console.error(error)
    }
  }
}

function startDiscovery() {
  const adapter = bluetooth.adapter
  if (adapter?.powered && !adapter.discovering) {
    try {
      adapter.start_discovery()
    } catch (error) {
      console.error(error)
    }
  }
}

export function setNetworkMenu(menu: Menu) {
  if (openMenu.get() === "bluetooth" && menu !== "bluetooth") stopDiscovery()
  if (menu === "wifi") network.wifi?.scan()
  if (menu === "bluetooth") startDiscovery()
  if (menu !== "") setShownMenu(menu)
  setOpenMenu(menu)
}

function toggleMenu(menu: Menu) {
  setNetworkMenu(openMenu.get() === menu ? "" : menu)
}

function SplitToggle(props: {
  icon: any
  label: any
  active: any
  menu: Menu
  onToggle: () => void
}) {
  return (
    <box
      hexpand
      cssClasses={props.active((on: boolean) =>
        on ? ["qs-split", "on"] : ["qs-split"],
      )}
    >
      <button hexpand class="qs-main" onClicked={props.onToggle}>
        <box spacing={8}>
          <image iconName={props.icon} />
          <label label={props.label} ellipsize={END} xalign={0} hexpand />
        </box>
      </button>
      <button class="qs-more" onClicked={() => toggleMenu(props.menu)}>
        <image
          iconName={openMenu((menu) =>
            menu === props.menu ? "pan-up-symbolic" : "pan-down-symbolic",
          )}
        />
      </button>
    </box>
  )
}

export function WifiToggle() {
  const wifi = network.wifi
  if (!wifi) {
    return (
      <SplitToggle
        icon="network-wireless-disabled-symbolic"
        label="Wi-Fi"
        active={openMenu(() => false)}
        menu="wifi"
        onToggle={() => {}}
      />
    )
  }

  return (
    <SplitToggle
      icon={createBinding(wifi, "iconName")}
      label={createBinding(wifi, "ssid")((ssid) => ssid || "Wi-Fi")}
      active={createBinding(wifi, "enabled")}
      menu="wifi"
      onToggle={() => (wifi.enabled = !wifi.enabled)}
    />
  )
}

export function BluetoothToggle() {
  const powered = createBinding(bluetooth, "isPowered")
  const connected = createBinding(bluetooth, "isConnected")
  const label = createComputed(() => {
    connected()
    return bluetooth.devices.find((device) => device.connected)?.alias || "Bluetooth"
  })

  return (
    <SplitToggle
      icon={powered((on) =>
        on ? "bluetooth-active-symbolic" : "bluetooth-disabled-symbolic",
      )}
      label={label}
      active={powered}
      menu="bluetooth"
      onToggle={() => {
        if (!bluetooth.adapter) return
        if (bluetooth.isPowered) stopDiscovery()
        bluetooth.toggle()
      }}
    />
  )
}

function strongestPerName(accessPoints: AstalNetwork.AccessPoint[]) {
  const byName = new Map<string, AstalNetwork.AccessPoint>()
  for (const accessPoint of accessPoints) {
    const name = accessPoint.ssid
    if (!name) continue
    const current = byName.get(name)
    if (!current || accessPoint.active || (!current.active && accessPoint.strength > current.strength)) {
      byName.set(name, accessPoint)
    }
  }
  return [...byName.values()].sort(
    (first, second) =>
      Number(second.active) - Number(first.active) || second.strength - first.strength,
  )
}

function WifiList({ wifi }: { wifi: AstalNetwork.Wifi }) {
  const accessPoints = createBinding(wifi, "accessPoints")(strongestPerName)
  const enabled = createBinding(wifi, "enabled")
  const scanning = createBinding(wifi, "scanning")
  const [status, setStatus] = createState("")
  const [askingFor, setAskingFor] = createState<AstalNetwork.AccessPoint | null>(null)

  function connect(accessPoint: AstalNetwork.AccessPoint, password: string | null) {
    setAskingFor(null)
    setStatus(`Connecting to ${accessPoint.ssid}…`)
    accessPoint.activate(password, (_source, result) => {
      try {
        accessPoint.activate_finish(result)
        setStatus("")
      } catch (error) {
        console.error(error)
        if (accessPoint.requiresPassword) {
          setStatus("Wrong Password? Try Again.")
          setAskingFor(accessPoint)
        } else {
          setStatus("Couldn't Connect.")
        }
      }
    })
  }

  function onRowClicked(accessPoint: AstalNetwork.AccessPoint) {
    if (accessPoint.active) {
      wifi.deactivate_connection((_source, result) => {
        try {
          wifi.deactivate_connection_finish(result)
        } catch (error) {
          console.error(error)
        }
      })
      return
    }
    if (accessPoint.requiresPassword && accessPoint.connections.length === 0) {
      setStatus("")
      setAskingFor(accessPoint)
      return
    }
    connect(accessPoint, null)
  }

  return (
    <box orientation={VERTICAL} spacing={6}>
      <box class="section-header">
        <label class="section-title" hexpand xalign={0} label="Wi-Fi Networks" />
        <button
          class="text-btn"
          sensitive={scanning((busy) => !busy)}
          visible={enabled}
          onClicked={() => wifi.scan()}
        >
          <label label={scanning((busy) => (busy ? "Scanning…" : "Scan"))} />
        </button>
      </box>
      <label class="empty" visible={enabled((on) => !on)} label="Wi-Fi Is Off." />
      <label
        class="net-status"
        xalign={0}
        visible={status((text) => text !== "")}
        label={status}
      />
      <box class="net-password" spacing={6} visible={askingFor((accessPoint) => accessPoint !== null)}>
        <entry
          hexpand
          visibility={false}
          inputPurpose={Gtk.InputPurpose.PASSWORD}
          placeholderText={askingFor((accessPoint) =>
            accessPoint ? `Password for ${accessPoint.ssid}` : "Password",
          )}
          onMap={(self) => self.grab_focus()}
          onActivate={(self) => {
            const accessPoint = askingFor.get()
            if (accessPoint && self.text) connect(accessPoint, self.text)
            self.text = ""
          }}
        />
        <button class="text-btn" onClicked={() => setAskingFor(null)}>
          <label label="Cancel" />
        </button>
      </box>
      <Gtk.ScrolledWindow
        visible={enabled}
        hscrollbarPolicy={Gtk.PolicyType.NEVER}
        propagateNaturalHeight
        maxContentHeight={LIST_HEIGHT}
      >
        <box orientation={VERTICAL} spacing={2}>
          <For each={accessPoints}>
            {(accessPoint) => (
              <button
                cssClasses={createBinding(accessPoint, "active")((active) =>
                  active ? ["net-row", "active"] : ["net-row"],
                )}
                onClicked={() => onRowClicked(accessPoint)}
              >
                <box spacing={10}>
                  <image iconName={createBinding(accessPoint, "iconName")} />
                  <label
                    hexpand
                    xalign={0}
                    ellipsize={END}
                    label={accessPoint.ssid ?? ""}
                  />
                  <image
                    class="net-lock"
                    iconName="changes-prevent-symbolic"
                    visible={accessPoint.requiresPassword}
                  />
                  <image
                    iconName="object-select-symbolic"
                    visible={createBinding(accessPoint, "active")}
                  />
                </box>
              </button>
            )}
          </For>
        </box>
      </Gtk.ScrolledWindow>
    </box>
  )
}

function deviceOrder(devices: AstalBluetooth.Device[]) {
  return devices
    .filter((device) => device.name)
    .sort(
      (first, second) =>
        Number(second.connected) - Number(first.connected) ||
        Number(second.paired) - Number(first.paired) ||
        first.alias.localeCompare(second.alias),
    )
}

function deviceDetail(device: AstalBluetooth.Device) {
  if (device.connecting) return "Connecting…"
  if (device.connected) {
    const battery = device.batteryPercentage
    return battery >= 0 ? `Connected · ${Math.round(battery * 100)}%` : "Connected"
  }
  return device.paired ? "Paired" : "New Device"
}

function runAsync(
  start: (callback: (source: any, result: any) => void) => void,
  finish: (result: any) => void,
) {
  start((_source, result) => {
    try {
      finish(result)
    } catch (error) {
      console.error(error)
    }
  })
}

function onDeviceClicked(device: AstalBluetooth.Device) {
  if (device.connecting) return
  if (device.connected) {
    runAsync(
      (callback) => device.disconnect_device(callback),
      (result) => device.disconnect_device_finish(result),
    )
    return
  }
  const connectDevice = () =>
    runAsync(
      (callback) => device.connect_device(callback),
      (result) => device.connect_device_finish(result),
    )
  if (device.paired) {
    connectDevice()
    return
  }
  const handler = device.connect("notify::paired", () => {
    if (!device.paired) return
    device.disconnect(handler)
    connectDevice()
  })
  try {
    device.trusted = true
    device.pair()
  } catch (error) {
    device.disconnect(handler)
    console.error(error)
  }
}

function DeviceRow({ device }: { device: AstalBluetooth.Device }) {
  const connected = createBinding(device, "connected")
  const connecting = createBinding(device, "connecting")
  const paired = createBinding(device, "paired")
  const battery = createBinding(device, "batteryPercentage")
  const detail = createComputed(() => {
    connected()
    connecting()
    paired()
    battery()
    return deviceDetail(device)
  })

  return (
    <button
      cssClasses={connected((on) => (on ? ["net-row", "active"] : ["net-row"]))}
      onClicked={() => onDeviceClicked(device)}
    >
      <box spacing={10}>
        <image iconName={device.icon ? `${device.icon}-symbolic` : "bluetooth-active-symbolic"} />
        <box orientation={VERTICAL} hexpand valign={CENTER}>
          <label xalign={0} ellipsize={END} label={createBinding(device, "alias")} />
          <label class="net-detail" xalign={0} label={detail} />
        </box>
        <image iconName="object-select-symbolic" visible={connected} />
      </box>
    </button>
  )
}

function BluetoothList() {
  const powered = createBinding(bluetooth, "isPowered")
  const devices = createBinding(bluetooth, "devices")(deviceOrder)
  const adapter = bluetooth.adapter

  if (!adapter) return <label class="empty" label="No Bluetooth Adapter." />

  const discovering = createBinding(adapter, "discovering")

  return (
    <box orientation={VERTICAL} spacing={6}>
      <box class="section-header">
        <label class="section-title" hexpand xalign={0} label="Bluetooth Devices" />
        <button
          class="text-btn"
          visible={powered}
          sensitive={discovering((busy) => !busy)}
          onClicked={startDiscovery}
        >
          <label label={discovering((busy) => (busy ? "Scanning…" : "Scan"))} />
        </button>
      </box>
      <label class="empty" visible={powered((on) => !on)} label="Bluetooth Is Off." />
      <Gtk.ScrolledWindow
        visible={powered}
        hscrollbarPolicy={Gtk.PolicyType.NEVER}
        propagateNaturalHeight
        maxContentHeight={LIST_HEIGHT}
      >
        <box orientation={VERTICAL} spacing={2}>
          <For each={devices}>{(device) => <DeviceRow device={device} />}</For>
        </box>
      </Gtk.ScrolledWindow>
    </box>
  )
}

export function NetworkMenu() {
  const [childShown, setChildShown] = createState(false)

  return (
    <revealer
      transitionType={Gtk.RevealerTransitionType.SLIDE_DOWN}
      transitionDuration={180}
      revealChild={openMenu((menu) => menu !== "")}
      visible={createComputed(() => openMenu() !== "" || childShown())}
      onNotifyChildRevealed={(self) => setChildShown(self.childRevealed)}
    >
      <box class="card net-menu" orientation={VERTICAL}>
        <With value={shownMenu}>
          {(menu) => {
            if (menu === "wifi") {
              return network.wifi ? (
                <WifiList wifi={network.wifi} />
              ) : (
                <label class="empty" label="No Wi-Fi Adapter." />
              )
            }
            if (menu === "bluetooth") return <BluetoothList />
            return <box />
          }}
        </With>
      </box>
    </revealer>
  )
}
