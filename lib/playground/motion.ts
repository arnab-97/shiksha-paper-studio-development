import type { Player, Point } from './types'
type Frame = Player & { arrival: number; time: number }
export type RemoteMotionBuffer = Frame[]
export const buffers = new Map<string, RemoteMotionBuffer>()
const delay = 120,
  horizon = 0.18
const moving = (p: Player) => p.animState === 'walk' || p.animState === 'run' || p.animState === 'jump'
const angle = (r: number) => Math.atan2(Math.sin(r), Math.cos(r))
const separation = (a: Player, b: Player) => Math.hypot(...a.position.map((x, i) => x - b.position[i]))

// Use sender *intervals* to smooth bunching. Only the receiver clock defines the timeline.
export function recordMotion(p: Player) {
  const frames = buffers.get(p.userId) ?? []
  const prev = frames.at(-1),
    arrival = p.arrival ?? performance.now()
  let time = arrival
  if (prev && (prev.zone !== p.zone || separation(prev, p) > 9)) frames.length = 0
  else if (prev) {
    if (arrival <= prev.arrival) return false
    const gap = arrival - prev.arrival
    if (gap > 300) {
      const parked = sample(frames, arrival - 70)
      frames.length = 0
      frames.push({ ...parked, arrival: arrival - 70, time: arrival - 70 })
    } else if (prev.ts !== undefined && p.ts !== undefined) {
      const spacing = p.ts - prev.ts
      if (spacing > 0 && spacing < 300) {
        const expected = prev.time + spacing
        time = Math.max(arrival - 65, Math.min(arrival + 65, expected + (arrival - expected) * 0.1))
      }
      time = Math.max(prev.time + 0.1, time)
    }
  }
  const reset = !frames.length
  frames.push({ ...p, position: [...p.position], arrival, time })
  if (frames.length > 10) frames.shift()
  buffers.set(p.userId, frames)
  return reset
}
function sample(frames: RemoteMotionBuffer, time: number): Player {
  const i = frames.findIndex((f) => f.time >= time)
  if (i === 0) return frames[0]
  const a = i < 0 ? frames[frames.length - 1] : frames[i - 1]
  const [x, y, z] = a.position
  if (i < 0) {
    if (!moving(a)) return a
    const t = Math.min(horizon, (time - a.time) / 1000)
    const vx = a.vx ?? 0,
      vz = a.vz ?? 0
    // Integral of a linearly decaying velocity, bounded even during long stalls.
    const d = t * (1 - t / (2 * horizon)) * Math.min(1, 6.7 / Math.max(0.001, Math.hypot(vx, vz)))
    const height =
      a.animState === 'jump' ? (t >= horizon ? 0 : Math.max(0, Math.min(1.5, y + (a.vy ?? 0) * t - 8.75 * t * t))) : y
    return { ...a, animState: t >= horizon ? 'idle' : a.animState, position: [x + d * vx, height, z + d * vz] }
  }
  const b = frames[i],
    u = (time - a.time) / (b.time - a.time)
  const position: Point = [x + (b.position[0] - x) * u, y + (b.position[1] - y) * u, z + (b.position[2] - z) * u]
  return { ...(u < 0.5 ? a : b), position, rotationY: a.rotationY + angle(b.rotationY - a.rotationY) * u }
}
export function pose(p: Player, now = performance.now()) {
  const frames = buffers.get(p.userId)
  return frames?.length ? sample(frames, now - delay) : p
}

// Just one displayed pose per classmate. This also softens corrections after a lost packet.
export function advanceMotion(previous: Player, now: number, delta: number): Player {
  const target = pose(previous, now)
  const dt = Math.min(0.08, Math.max(0.001, delta))
  const d = separation(previous, target)
  if (previous.zone !== target.zone || d > 9) return { ...target, speed: 0 }
  const blend = Math.min(1 - Math.exp(-32 * dt), (dt * 10) / Math.max(0.001, d))
  const [x, y, z] = previous.position
  const position: Point = [
    x + (target.position[0] - x) * blend,
    y + (target.position[1] - y) * blend,
    z + (target.position[2] - z) * blend,
  ]
  const speed = Math.min(6.7, Math.hypot(position[0] - x, position[2] - z) / dt)
  return {
    ...target,
    position,
    speed,
    rotationY: previous.rotationY + angle(target.rotationY - previous.rotationY) * (1 - Math.exp(-28 * dt)),
  }
}
