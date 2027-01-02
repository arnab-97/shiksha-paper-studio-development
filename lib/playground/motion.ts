import type { Player } from './types'

const BUFFER_SIZE = 6
export const INTERPOLATION_DELAY_MS = 120
const MAX_PREDICTION_SECONDS = .25
const MAX_SPEED = 6.7

export const angleDelta = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

export type RemotePose = { x: number; y: number; z: number; yaw: number; mode: Player['animState']; generation: number }
type Sample = Omit<RemotePose, 'generation'> & { at: number; vx: number; vz: number }

export class RemoteMotionBuffer {
  private samples: Sample[] = []
  private generation = 0
  private sourceVersion = -Infinity
  private seat: Player['seatedGroupId'] = null

  push(player: Player, at: number) {
    const seatChanged = this.seat !== player.seatedGroupId
    if (!seatChanged && player.updatedAt <= this.sourceVersion) return
    this.sourceVersion = player.updatedAt
    const [x, y, z] = player.position
    const previous = this.samples.at(-1)
    const displacement = previous ? Math.hypot(x - previous.x, z - previous.z) : 0
    const snap = !previous || Math.hypot(displacement, y - previous.y) > 8
    this.seat = player.seatedGroupId
    const mode = player.animState, yaw = player.rotationY
    if (!snap && !seatChanged && previous && x === previous.x && y === previous.y && z === previous.z && mode === previous.mode && yaw === previous.yaw && !previous.vx && !previous.vz) return
    if (snap) { this.samples.length = 0; this.generation++ }
    const seconds = previous ? Math.max(.001, (at - previous.at) / 1000) : 0
    const moving = mode === 'walk' || mode === 'run' || mode === 'jump'
    const velocityScale = moving && !snap && !seatChanged ? Math.min(1 / seconds, MAX_SPEED / Math.max(displacement, .001)) : 0
    if (this.samples.length === BUFFER_SIZE) this.samples.shift()
    this.samples.push({ x, y, z, yaw, mode, at, vx: previous ? (x - previous.x) * velocityScale : 0, vz: previous ? (z - previous.z) * velocityScale : 0 })
  }

  read(now: number, out: RemotePose) {
    const first = this.samples[0], latest = this.samples.at(-1)
    if (!first || !latest) return false
    const renderAt = now - INTERPOLATION_DELAY_MS
    const index = this.samples.findIndex(sample => sample.at > renderAt)
    const a = index > 0 ? this.samples[index - 1] : index === 0 ? first : latest
    const b = index > 0 ? this.samples[index] : a
    const t = a === b ? 0 : (renderAt - a.at) / (b.at - a.at)
    const elapsed = a === latest ? Math.max(0, (renderAt - a.at) / 1000) : 0
    const u = Math.min(1, elapsed / MAX_PREDICTION_SECONDS)
    const prediction = MAX_PREDICTION_SECONDS * (u - u * u * u / 3)
    out.x = Math.max(-27, Math.min(27, lerp(a.x, b.x, t) + a.vx * prediction))
    out.y = lerp(a.y, b.y, t)
    out.z = Math.max(-27, Math.min(27, lerp(a.z, b.z, t) + a.vz * prediction))
    out.yaw = a.yaw + angleDelta(a.yaw, b.yaw) * t
    out.mode = a.mode === 'jump' && elapsed > MAX_PREDICTION_SECONDS ? 'idle' : a.mode
    if (out.mode === 'idle' && a.mode === 'jump') out.y *= Math.max(0, 1 - (elapsed - MAX_PREDICTION_SECONDS) / .25)
    out.generation = this.generation
    return true
  }
}
