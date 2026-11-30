import app from "ags/gtk4/app"
import style from "./style.scss"
import Bar from "./widget/Bar"
import NotificationPopups from "./widget/NotificationPopups"
import Launcher from "./widget/Launcher"
import PowerMenu from "./widget/PowerMenu"
import ControlCenter from "./widget/ControlCenter"


app.start({
  css: style,
  main() {
    app.get_monitors().map(Bar)
    NotificationPopups()
    Launcher()
    PowerMenu()
    ControlCenter()
  },
})