import { createPoll } from "ags/time"
import { readFile } from "ags/file"
import { exec, execAsync } from "ags/process"
import GLib from "gi://GLib"

export const HISTORY = 60 // samples, 2 s apart = last 2 minutes

export type Sample = {
  cpu: number
  cpuTemp: number
  gpu: number
  gpuTemp: number
  ram: number
  ramTotal: number
  down: number // bytes/s
  up: number // bytes/s
}

const cpuTempPath = (() => {
  try {
    return exec([
      "sh",
      "-c",
      'for d in /sys/class/hwmon/hwmon*; do [ "$(cat $d/name)" = coretemp ] && echo $d/temp1_input && break; done',
    ]).trim()
  } catch {
    return ""
  }
})()

let prevCpu: { idle: number; total: number } | null = null
function readCpu() {
  const nums = readFile("/proc/stat")
    .split("\n")[0]
    .trim()
    .split(/\s+/)
    .slice(1, 8)
    .map(Number)
  const idle = nums[3] + nums[4]
  const total = nums.reduce((a, b) => a + b, 0)
  const prev = prevCpu
  prevCpu = { idle, total }
  if (!prev || total <= prev.total) return 0
  return Math.round(100 * (1 - (idle - prev.idle) / (total - prev.total)))
}

function readRam() {
  const info = readFile("/proc/meminfo")
  const get = (key: string) =>
    Number(info.match(new RegExp(`${key}:\\s+(\\d+)`))![1])
  const total = get("MemTotal")
  return {
    ram: (total - get("MemAvailable")) / 1048576,
    ramTotal: total / 1048576,
  }
}

let prevNet: { rx: number; tx: number; t: number } | null = null
function readNet() {
  let rx = 0
  let tx = 0
  for (const line of readFile("/proc/net/dev").split("\n").slice(2)) {
    const [iface, rest] = line.split(":")
    if (!rest || /^(lo|docker|veth|virbr|br-)/.test(iface.trim())) continue
    const f = rest.trim().split(/\s+/).map(Number)
    rx += f[0]
    tx += f[8]
  }
  const now = GLib.get_monotonic_time() / 1e6
  const prev = prevNet
  prevNet = { rx, tx, t: now }
  if (!prev) return { down: 0, up: 0 }
  const dt = now - prev.t
  return {
    down: Math.max(0, (rx - prev.rx) / dt),
    up: Math.max(0, (tx - prev.tx) / dt),
  }
}

export const history = createPoll<Sample[]>([], 2000, async (prev) => {
  let gpu = 0
  let gpuTemp = 0
  try {
    const out = await execAsync([
      "nvidia-smi",
      "--query-gpu=utilization.gpu,temperature.gpu",
      "--format=csv,noheader,nounits",
    ])
    ;[gpu, gpuTemp] = out.split(",").map((s) => parseInt(s.trim(), 10) || 0)
  } catch {}

  const sample: Sample = {
    cpu: readCpu(),
    cpuTemp: cpuTempPath ? Math.round(Number(readFile(cpuTempPath)) / 1000) : 0,
    gpu,
    gpuTemp,
    ...readRam(),
    ...readNet(),
  }
  const next = [...prev, sample]
  return next.length > HISTORY ? next.slice(-HISTORY) : next
})

export const latest = history((h) => h[h.length - 1])

export function fmtSpeed(bytesPerSec: number) {
  if (bytesPerSec >= 1048576)
    return `${(bytesPerSec / 1048576).toFixed(1)} MB/s`
  return `${Math.round(bytesPerSec / 1024)} KB/s`
}
