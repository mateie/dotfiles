import { Gtk } from "ags/gtk4"
import { With } from "ags"
import { createPoll } from "ags/time"
import GLib from "gi://GLib"
import Pango from "gi://Pango"

const { VERTICAL } = Gtk.Orientation
const { CENTER, BASELINE_CENTER } = Gtk.Align

type Day = { name: string; desc: string; hi: string; lo: string }
type Weather = {
  ok: boolean
  temp: string
  desc: string
  feels: string
  humidity: string
  days: Day[]
}

const EMPTY: Weather = {
  ok: false,
  temp: "",
  desc: "",
  feels: "",
  humidity: "",
  days: [],
}

function dayName(date: string) {
  const dt = GLib.DateTime.new_from_iso8601(
    `${date}T12:00:00`,
    GLib.TimeZone.new_local(),
  )
  return dt ? dt.format("%a")! : date
}

// Full forecast from wttr.in (location from IP), refreshed every 30 minutes
const weather = createPoll<Weather>(
  EMPTY,
  1800000,
  ["curl", "-sf", "wttr.in/?format=j1"],
  (out) => {
    try {
      const j = JSON.parse(out)
      const cur = j.current_condition[0]
      return {
        ok: true,
        temp: `${cur.temp_F}°`,
        desc: cur.weatherDesc[0].value,
        feels: `Feels Like ${cur.FeelsLikeF}°`,
        humidity: `Humidity ${cur.humidity}%`,
        days: j.weather.slice(0, 3).map((d: any) => ({
          name: dayName(d.date),
          desc: d.hourly?.[4]?.weatherDesc?.[0]?.value ?? "",
          hi: `${d.maxtempF}°`,
          lo: `${d.mintempF}°`,
        })),
      }
    } catch {
      return EMPTY
    }
  },
)

export default function Clock() {
  const time = createPoll(
    "",
    1000,
    () => GLib.DateTime.new_now_local().format("%H:%M")!,
  )
  const date = createPoll(
    "",
    60000,
    () => GLib.DateTime.new_now_local().format("%a %d %b")!,
  )

  return (
    <menubutton class="chip clock" valign={CENTER}>
      <box spacing={10}>
        <label class="date" valign={BASELINE_CENTER} label={date} />
        <label class="time" valign={BASELINE_CENTER} label={time} />
      </box>
      <popover class="clock-popover">
        <box orientation={VERTICAL} spacing={14} widthRequest={300}>
          {/* current weather */}
          <With value={weather}>
            {(w) =>
              w.ok ? (
                <box class="wx-now" spacing={14}>
                  <label class="wx-temp" valign={CENTER} label={w.temp} />
                  <box orientation={VERTICAL} valign={CENTER} hexpand>
                    <label
                      class="wx-desc"
                      xalign={0}
                      ellipsize={Pango.EllipsizeMode.END}
                      label={w.desc}
                    />
                    <label
                      class="wx-meta"
                      xalign={0}
                      label={`${w.feels}  ·  ${w.humidity}`}
                    />
                  </box>
                </box>
              ) : (
                <label class="wx-meta" xalign={0} label="Weather Unavailable" />
              )
            }
          </With>

          <Gtk.Calendar class="cal" />

          {/* 3-day forecast */}
          <With value={weather}>
            {(w) => (
              <box
                class="wx-days"
                orientation={VERTICAL}
                spacing={6}
                visible={w.ok}
              >
                {w.days.map((d) => (
                  <box spacing={10}>
                    <label
                      class="wx-day"
                      xalign={0}
                      widthChars={4}
                      label={d.name}
                    />
                    <label
                      class="wx-day-desc"
                      xalign={0}
                      hexpand
                      ellipsize={Pango.EllipsizeMode.END}
                      label={d.desc}
                    />
                    <label class="wx-hi" label={d.hi} />
                    <label class="wx-lo" label={d.lo} />
                  </box>
                ))}
              </box>
            )}
          </With>
        </box>
      </popover>
    </menubutton>
  )
}
