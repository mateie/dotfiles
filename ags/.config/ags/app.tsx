import app from "ags/gtk4/app"
import { For, This, createBinding } from "ags"
import style from "./style.scss"
import Bar from "./widget/Bar"
import NotificationPopups from "./widget/NotificationPopups"
import Launcher from "./widget/Launcher"
import PowerMenu from "./widget/PowerMenu"
import ControlCenter from "./widget/ControlCenter"
import OSD from "./widget/OSD"
import Overview from "./widget/Overview"
import WallpaperPicker from "./widget/WallpaperPicker"
import Cheatsheet from "./widget/Cheatsheet"

app.start({
  css: style,
  main() {
    NotificationPopups()
    Launcher()
    PowerMenu()
    ControlCenter()
    OSD()
    Overview()
    WallpaperPicker()
    Cheatsheet()

    const monitors = createBinding(app, "monitors")

    return (
      <For each={monitors}>
        {(monitor) => (
          <This this={app}>
            <Bar gdkmonitor={monitor} />
          </This>
        )}
      </For>
    )
  },
})
