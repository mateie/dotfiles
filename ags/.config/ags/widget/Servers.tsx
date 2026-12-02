import { Gtk } from "ags/gtk4"
import { For, createState } from "ags"
import { readFile } from "ags/file"
import { fetch } from "ags/fetch"
import { execAsync } from "ags/process"
import GLib from "gi://GLib"
import Pango from "gi://Pango"

const HOME = GLib.get_home_dir()
const CONFIG = `${HOME}/.config/mutualzz-status.json`
const DOKPLOY_KEY = `${HOME}/.config/dokploy-key`
const CF_ACCESS_TOKEN = `${HOME}/.config/cf-access-token` // line 1: client id, line 2: client secret
const INTERVAL_S = 60
const { VERTICAL } = Gtk.Orientation
const { CENTER } = Gtk.Align

type Service = { name: string; url: string }
type Result = { name: string; up: boolean; ms: number; code: number }
type Minecraft = {
  online: boolean
  players: number
  max: number
  version: string
} | null
type DeployState = "live" | "deploying" | "failed" | "stopped"
type Deploy = { name: string; project: string; state: DeployState }
type Status = {
  services: Result[]
  mc: Minecraft
  deploys: Deploy[] | null
  dokployUrl: string
  checked: string
}

type Config = { services: Service[]; minecraft?: string; dokploy?: string }

function loadConfig(): Config {
  try {
    return JSON.parse(readFile(CONFIG))
  } catch {
    return { services: [] }
  }
}

function readSecret(path: string): string {
  try {
    return readFile(path).trim()
  } catch {
    return ""
  }
}

// Cloudflare Access service token headers, if configured
function cfAccessHeaders(): Record<string, string> {
  const [id, secret] = readSecret(CF_ACCESS_TOKEN)
    .split("\n")
    .map((s) => s.trim())
  return id && secret
    ? { "CF-Access-Client-Id": id, "CF-Access-Client-Secret": secret }
    : {}
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    p,
    new Promise<never>((_, rej) =>
      setTimeout(() => rej(new Error("timeout")), ms),
    ),
  ])
}

// ---------- health checks ----------

async function check(s: Service): Promise<Result> {
  const t0 = GLib.get_monotonic_time()
  try {
    const r = await withTimeout(
      fetch(s.url, { headers: { "User-Agent": "azrael-ags-status" } }),
      6000,
    )
    return {
      name: s.name,
      up: r.ok,
      ms: Math.round((GLib.get_monotonic_time() - t0) / 1000),
      code: r.status,
    }
  } catch {
    return { name: s.name, up: false, ms: 0, code: 0 }
  }
}

async function checkMinecraft(addr?: string): Promise<Minecraft> {
  if (!addr) return null
  try {
    const r = await withTimeout(
      fetch(`https://api.mcsrvstat.us/3/${encodeURIComponent(addr)}`, {
        headers: { "User-Agent": "azrael-ags-status" },
      }),
      8000,
    )
    const j = await r.json()
    return {
      online: !!j.online,
      players: j.players?.online ?? 0,
      max: j.players?.max ?? 0,
      version: j.version ?? "",
    }
  } catch {
    return { online: false, players: 0, max: 0, version: "" }
  }
}

// ---------- dokploy ----------

const DEPLOY_STATE: Record<string, DeployState> = {
  done: "live",
  running: "deploying",
  error: "failed",
  idle: "stopped",
}

async function checkDokploy(url?: string): Promise<Deploy[] | null> {
  const key = readSecret(DOKPLOY_KEY)
  if (!url || !key) return null
  try {
    const r = await withTimeout(
      fetch(`${url.replace(/\/$/, "")}/api/project.all`, {
        headers: {
          "x-api-key": key,
          accept: "application/json",
          ...cfAccessHeaders(),
        },
      }),
      8000,
    )
    if (!r.ok) return null
    const projects = await r.json()
    const out: Deploy[] = []
    for (const p of projects ?? []) {
      // older Dokploy lists services on the project, newer on project.environments[]
      const containers = [p, ...(p.environments ?? [])]
      for (const c of containers) {
        for (const a of c.applications ?? []) {
          out.push({
            name: a.name,
            project: p.name,
            state: DEPLOY_STATE[a.applicationStatus] ?? "stopped",
          })
        }
        for (const a of c.compose ?? []) {
          out.push({
            name: a.name,
            project: p.name,
            state: DEPLOY_STATE[a.composeStatus] ?? "stopped",
          })
        }
      }
    }
    return out
  } catch {
    return null
  }
}

// ---------- state ----------

const [status, setStatus] = createState<Status>({
  services: [],
  mc: null,
  deploys: null,
  dokployUrl: "",
  checked: "",
})
let running = false

async function refresh() {
  if (running) return
  running = true
  try {
    const cfg = loadConfig()
    const [services, mc, deploys] = await Promise.all([
      Promise.all(cfg.services.map(check)),
      checkMinecraft(cfg.minecraft),
      checkDokploy(cfg.dokploy),
    ])
    setStatus({
      services,
      mc,
      deploys,
      dokployUrl: cfg.dokploy ?? "",
      checked: GLib.DateTime.new_now_local().format("%H:%M")!,
    })
  } finally {
    running = false
  }
}

refresh()
GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, INTERVAL_S, () => {
  refresh()
  return GLib.SOURCE_CONTINUE
})

const failedDeploys = (s: Status) =>
  (s.deploys ?? []).filter((d) => d.state === "failed").length
const downCount = (s: Status) =>
  s.services.filter((r) => !r.up).length +
  (s.mc && !s.mc.online ? 1 : 0) +
  failedDeploys(s)
const totalCount = (s: Status) => s.services.length + (s.mc ? 1 : 0)
const deploying = (s: Status) =>
  (s.deploys ?? []).some((d) => d.state === "deploying")

const STATE_LABEL: Record<DeployState, string> = {
  live: "Live",
  deploying: "Deploying",
  failed: "Failed",
  stopped: "Stopped",
}

// ---------- chip ----------

export default function ServersChip() {
  return (
    <menubutton
      cssClasses={status((s) => {
        const c = ["chip", "servers"]
        if (downCount(s) > 0) c.push("down")
        else if (deploying(s)) c.push("deploying")
        return c
      })}
      valign={CENTER}
      visible={status((s) => totalCount(s) > 0 || s.deploys !== null)}
    >
      <box spacing={6}>
        <box class="srv-dot" valign={CENTER} />
        <label
          valign={CENTER}
          label={status((s) =>
            downCount(s) > 0
              ? `${downCount(s)} Down`
              : deploying(s)
                ? "Deploying"
                : `${totalCount(s)} Up`,
          )}
        />
      </box>
      <popover class="srv-popover">
        <box orientation={VERTICAL} spacing={8} widthRequest={320}>
          <box>
            <label class="srv-head" xalign={0} hexpand label="Servers" />
            <button class="srv-refresh" onClicked={() => refresh()}>
              <image iconName="view-refresh-symbolic" />
            </button>
          </box>

          <For each={status((s) => s.services)}>
            {(r) => (
              <box
                cssClasses={r.up ? ["srv-row"] : ["srv-row", "down"]}
                spacing={10}
              >
                <box class="srv-dot" valign={CENTER} />
                <label class="srv-name" xalign={0} hexpand label={r.name} />
                <label
                  class="srv-meta"
                  label={
                    r.up
                      ? `${r.ms} ms`
                      : r.code
                        ? `Error ${r.code}`
                        : "Unreachable"
                  }
                />
              </box>
            )}
          </For>

          <box
            cssClasses={status((s) =>
              s.mc && !s.mc.online ? ["srv-row", "down"] : ["srv-row"],
            )}
            spacing={10}
            visible={status((s) => s.mc !== null)}
          >
            <box class="srv-dot" valign={CENTER} />
            <label class="srv-name" xalign={0} hexpand label="Minecraft" />
            <label
              class="srv-meta"
              label={status((s) =>
                !s.mc
                  ? ""
                  : s.mc.online
                    ? `${s.mc.players}/${s.mc.max} Players`
                    : "Offline",
              )}
            />
          </box>

          {/* dokploy deploys */}
          <box
            orientation={VERTICAL}
            spacing={4}
            visible={status((s) => s.deploys !== null)}
          >
            <label class="srv-head deploys-head" xalign={0} label="Deploys" />
            <For each={status((s) => s.deploys ?? [])}>
              {(d) => (
                <button
                  class={`dk-row ${d.state}`}
                  onClicked={() => {
                    const url = status.get().dokployUrl
                    if (url) execAsync(["xdg-open", url])
                  }}
                >
                  <box spacing={10}>
                    <box class="srv-dot" valign={CENTER} />
                    <box orientation={VERTICAL} hexpand>
                      <label
                        class="srv-name"
                        xalign={0}
                        maxWidthChars={26}
                        ellipsize={Pango.EllipsizeMode.END}
                        label={d.name}
                      />
                      <label class="srv-sub" xalign={0} label={d.project} />
                    </box>
                    <label
                      class="srv-meta"
                      valign={CENTER}
                      label={STATE_LABEL[d.state]}
                    />
                  </box>
                </button>
              )}
            </For>
          </box>

          <label
            class="srv-sub"
            xalign={0}
            label={status((s) =>
              s.checked ? `Checked ${s.checked}` : "Checking…",
            )}
          />
        </box>
      </popover>
    </menubutton>
  )
}
