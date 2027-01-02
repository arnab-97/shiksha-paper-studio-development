import type { Player } from './types'
export type RemoteMotionBuffer = (Player & { arrival: number })[]
export const buffers = new Map<string, RemoteMotionBuffer>()
export function recordMotion(p: Player) {
  const frames = buffers.get(p.userId) ?? []
  const prev = frames.at(-1),
    [x, y, z] = p.position
  const arrival = p.arrival ?? performance.now()
  if (prev && (prev.zone !== p.zone || Math.hypot(x - prev.position[0], z - prev.position[2]) > 8)) frames.length = 0
  else if (prev && arrival <= prev.arrival) return
  // Hold the last resting pose over long gaps instead of interpolating across an idle heartbeat.
  if (prev && frames.length && arrival - prev.arrival > 300)
    frames.push({ ...sample(frames, arrival - 70), arrival: arrival - 70 })
  frames.push({ ...p, position: [x, y, z], arrival })
  if (frames.length > 6) frames.splice(0, frames.length - 6)
  buffers.set(p.userId, frames)
}
function sample(frames: RemoteMotionBuffer, time: number): Player {
  const i = frames.findIndex((f) => f.arrival >= time)
  if (i === 0) return frames[0]
  const a = i < 0 ? frames[frames.length - 1] : frames[i - 1],
    [x, y, z] = a.position
  if (i < 0) {
    const vx = a.vx ?? 0,
      vz = a.vz ?? 0,
      t = Math.min(0.25, Math.max(0, (time - a.arrival) / 1000))
    const d = (t - t * t * 2) * Math.min(1, 6.7 / Math.max(0.001, Math.hypot(vx, vz)))
    return { ...a, position: [x + d * vx, y, z + d * vz] }
  }
  const b = frames[i],
    u = (time - a.arrival) / (b.arrival - a.arrival),
    r = b.rotationY - a.rotationY
  return {
    ...a,
    position: [x + (b.position[0] - x) * u, y + (b.position[1] - y) * u, z + (b.position[2] - z) * u],
    rotationY: a.rotationY + Math.atan2(Math.sin(r), Math.cos(r)) * u,
  }
}
export function pose(p: Player, now = performance.now()) {
  const frames = buffers.get(p.userId),
    last = frames?.at(-1)
  return frames && last && last.zone === p.zone && last.seatVersion === p.seatVersion ? sample(frames, now - 120) : p
}
