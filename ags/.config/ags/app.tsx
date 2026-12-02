import app from "ags/gtk4/app"
import { Gdk } from "ags/gtk4"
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
import Switcher from "./widget/Switcher"
import Desktop from "./widget/Desktop"
import Notes from "./widget/Notes"

// `ags request css <file>`: swap in a freshly compiled stylesheet (used by bloodtheme)
app.connect("request", (_app, argv: string[], res: (r: any) => void) => {
  if (argv[0] !== "css" || !argv[1]) return
  app.apply_css(argv[1], true)
  res("ok")
})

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
    Switcher()
    Desktop()
    Notes()

    return (
      <For each={createBinding(app, "monitors")}>
        {(monitor) => (
          <This this={app}>
            <Bar gdkmonitor={monitor as Gdk.Monitor} />
          </This>
        )}
      </For>
    )
  },
})
