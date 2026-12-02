import { Gtk } from "ags/gtk4"
import { For, createState } from "ags"
import { readFile } from "ags/file"
import { fetch } from "ags/fetch"
import { execAsync } from "ags/process"
import GLib from "gi://GLib"
import Pango from "gi://Pango"

const HOME = GLib.get_home_dir()
const BASE = "https://git.mutualzz.com"
const TOKEN_FILE = `${HOME}/.config/forgejo-token`
const CONFIG = `${HOME}/.config/mutualzz-status.json`
const FORGEJO_INTERVAL_S = 120
const CI_INTERVAL_S = 90
const { VERTICAL } = Gtk.Orientation
const { CENTER } = Gtk.Align

// ---------- Forgejo notifications ----------

type Notif = {
  id: number
  title: string
  type: string
  repo: string
  url: string
}
const TYPE_LABEL: Record<string, string> = {
  Pull: "PR",
  Issue: "Issue",
  Commit: "Commit",
  Repository: "Repo",
}

function token(): string {
  try {
    return readFile(TOKEN_FILE).trim()
  } catch {
    return ""
  }
}

const fjHeaders = () => ({
  Authorization: `token ${token()}`,
  Accept: "application/json",
})

const [notifs, setNotifs] = createState<Notif[]>([])
const [fjEnabled, setFjEnabled] = createState(false)

async function refreshForgejo() {
  if (!token()) return setFjEnabled(false)
  setFjEnabled(true)
  try {
    const r = await fetch(
      `${BASE}/api/v1/notifications?status-types=unread&limit=20`,
      { headers: fjHeaders() },
    )
    if (!r.ok) return
    const list = await r.json()
    setNotifs(
      list.map((n: any) => ({
        id: n.id,
        title: n.subject?.title ?? "",
        type: TYPE_LABEL[n.subject?.type] ?? n.subject?.type ?? "",
        repo: n.repository?.full_name ?? "",
        url: n.subject?.html_url || n.repository?.html_url || BASE,
      })),
    )
  } catch {}
}

async function openNotif(n: Notif) {
  execAsync(["xdg-open", n.url])
  try {
    await fetch(`${BASE}/api/v1/notifications/threads/${n.id}`, {
      method: "PATCH",
      headers: fjHeaders(),
    })
  } catch {}
  refreshForgejo()
}

async function markAllRead() {
  try {
    await fetch(`${BASE}/api/v1/notifications`, {
      method: "PUT",
      headers: fjHeaders(),
    })
  } catch {}
  refreshForgejo()
}

// ---------- GitHub Actions builds ----------

type Run = {
  id: number
  name: string
  title: string
  state: "running" | "passed" | "failed" | "cancelled"
  branch: string
  url: string
}

function githubRepo(): string {
  try {
    return JSON.parse(readFile(CONFIG)).github ?? ""
  } catch {
    return ""
  }
}

const [runs, setRuns] = createState<Run[]>([])
const seen = new Map<number, Run["state"]>()

function runState(r: any): Run["state"] {
  if (r.status !== "completed") return "running"
  if (r.conclusion === "success") return "passed"
  if (r.conclusion === "cancelled" || r.conclusion === "skipped")
    return "cancelled"
  return "failed"
}

async function refreshCI() {
  const repo = githubRepo()
  if (!repo) return setRuns([])
  try {
    const r = await fetch(
      `https://api.github.com/repos/${repo}/actions/runs?per_page=5`,
      {
        headers: {
          "User-Agent": "azrael-ags",
          Accept: "application/vnd.github+json",
        },
      },
    )
    if (!r.ok) return
    const j = await r.json()
    const list: Run[] = (j.workflow_runs ?? []).map((w: any) => ({
      id: w.id,
      name: w.name ?? "Workflow",
      title: w.display_title ?? "",
      state: runState(w),
      branch: w.head_branch ?? "",
      url: w.html_url,
    }))

    // notify when a build we saw running finishes
    for (const run of list) {
      const before = seen.get(run.id)
      if (before === "running" && run.state !== "running") {
        const verdict =
          run.state === "passed"
            ? "Passed"
            : run.state === "failed"
              ? "Failed"
              : "Cancelled"
        execAsync([
          "notify-send",
          run.state === "failed" ? "-u" : "-u",
          run.state === "failed" ? "critical" : "low",
          `Build ${verdict}`,
          `${run.name} — ${run.title}`,
        ])
      }
      seen.set(run.id, run.state)
    }
    setRuns(list)
  } catch {}
}

// ---------- timers ----------

refreshForgejo()
refreshCI()
GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, FORGEJO_INTERVAL_S, () => {
  refreshForgejo()
  return GLib.SOURCE_CONTINUE
})
GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, CI_INTERVAL_S, () => {
  refreshCI()
  return GLib.SOURCE_CONTINUE
})

// ---------- chip ----------

const STATE_LABEL: Record<Run["state"], string> = {
  running: "Building",
  passed: "Passed",
  failed: "Failed",
  cancelled: "Cancelled",
}

export default function ForgejoChip() {
  const count = notifs((n) => n.length)
  const latest = runs((r) => r[0])

  const chipClasses = notifs((n) => {
    const classes = ["chip", "forgejo"]
    if (n.length > 0) classes.push("unread")
    const l = runs.get()[0]
    if (l) classes.push(`ci-${l.state}`)
    return classes
  })

  return (
    <menubutton
      cssClasses={chipClasses}
      valign={CENTER}
      visible={fjEnabled((e) => e || githubRepo() !== "")}
    >
      <box spacing={6}>
        <box class="ci-dot" valign={CENTER} visible={latest((l) => !!l)} />
        <label class="tag" valign={CENTER} label="Git" />
        <label
          class="count"
          valign={CENTER}
          visible={count((c) => c > 0)}
          label={count((c) => `${c}`)}
        />
      </box>
      <popover class="fj-popover">
        <box orientation={VERTICAL} spacing={8} widthRequest={360}>
          {/* builds */}
          <box
            visible={runs((r) => r.length > 0)}
            orientation={VERTICAL}
            spacing={6}
          >
            <label class="fj-head" xalign={0} label="Builds" />
            <For each={runs}>
              {(run) => (
                <button
                  class={`ci-row ${run.state}`}
                  onClicked={() => execAsync(["xdg-open", run.url])}
                >
                  <box spacing={10}>
                    <box class="ci-row-dot" valign={CENTER} />
                    <box orientation={VERTICAL} hexpand>
                      <label
                        class="fj-title"
                        xalign={0}
                        maxWidthChars={34}
                        ellipsize={Pango.EllipsizeMode.END}
                        label={run.title || run.name}
                      />
                      <label
                        class="fj-repo"
                        xalign={0}
                        label={`${run.name} · ${run.branch}`}
                      />
                    </box>
                    <label
                      class="ci-state"
                      valign={CENTER}
                      label={STATE_LABEL[run.state]}
                    />
                  </box>
                </button>
              )}
            </For>
          </box>

          {/* forgejo notifications */}
          <box visible={fjEnabled} orientation={VERTICAL} spacing={6}>
            <box>
              <label class="fj-head" xalign={0} hexpand label="Forgejo" />
              <button
                class="fj-text-btn"
                visible={count((c) => c > 0)}
                onClicked={() => markAllRead()}
              >
                <label label="Mark All Read" />
              </button>
            </box>
            <label
              class="fj-empty"
              visible={count((c) => c === 0)}
              label="No Unread Notifications"
            />
            <For each={notifs}>
              {(n) => (
                <button class="fj-row" onClicked={() => openNotif(n)}>
                  <box spacing={10}>
                    <label
                      class="fj-type"
                      valign={CENTER}
                      widthChars={6}
                      label={n.type}
                    />
                    <box orientation={VERTICAL} hexpand>
                      <label
                        class="fj-title"
                        xalign={0}
                        maxWidthChars={34}
                        ellipsize={Pango.EllipsizeMode.END}
                        label={n.title}
                      />
                      <label class="fj-repo" xalign={0} label={n.repo} />
                    </box>
                  </box>
                </button>
              )}
            </For>
          </box>
        </box>
      </popover>
    </menubutton>
  )
}
