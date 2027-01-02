import { create } from 'zustand'
import { angleDelta, RemoteMotionBuffer, type RemotePose } from './motion'
import { emptySnapshot, type Player, type Snapshot } from './types'

export const usePlaygroundStore = create(() => ({ world: emptySnapshot, nearby: 0, prompt: '', marker: null as string | null }))
export const controls = { keys: new Set<string>(), x: 0, z: 0, run: false, jump: false, blocked: false, chatFocus: false }
export const worldFrame: { local: Player | null; remotes: Map<string, Player>; send: ((player: Player) => void) | null } = { local: null, remotes: new Map(), send: null }
const remoteMotion = new Map<string, { buffer: RemoteMotionBuffer; generation: number }>()
const pose: RemotePose = { x: 0, y: 0, z: 0, yaw: 0, mode: 'idle', generation: 0 }

export function sampleRemoteMotion(now: number, delta: number) {
  const blend = 1 - Math.exp(-24 * delta)
  for (const [id, player] of worldFrame.remotes) {
    const motion = remoteMotion.get(id)
    if (!motion?.buffer.read(now, pose)) continue
    const t = pose.generation !== motion.generation ? 1 : blend
    motion.generation = pose.generation
    const p = player.position
    p[0] += (pose.x - p[0]) * t; p[1] += (pose.y - p[1]) * t; p[2] += (pose.z - p[2]) * t
    player.rotationY += angleDelta(player.rotationY, pose.yaw) * t
    player.animState = pose.mode
  }
}

const sameProfiles = (a: Player[], b: Player[]) => a.length === b.length && a.every((p, i) => {
  const q = b[i]
  return p.userId === q.userId && p.displayName === q.displayName && p.gender === q.gender && p.level === q.level && p.petType === q.petType && p.petNickname === q.petNickname
})

function stableList<T>(previous: T[], incoming: T[]) {
  return JSON.stringify(previous) === JSON.stringify(incoming) ? previous : incoming
}

export function setWorld(world: Snapshot, selfId?: string, interpolate = true) {
  const arrival = performance.now()
  const present = new Set<string>()
  for (const player of world.players) {
    if (player.userId === selfId) continue
    present.add(player.userId)
    const previous = worldFrame.remotes.get(player.userId)
    if (interpolate) {
      const motion = remoteMotion.get(player.userId) ?? { buffer: new RemoteMotionBuffer(), generation: 0 }
      motion.buffer.push(player, arrival)
      remoteMotion.set(player.userId, motion)
    }
    if (!previous || !interpolate) worldFrame.remotes.set(player.userId, { ...player, position: [...player.position] })
    else {
      const { position: _position, rotationY: _yaw, animState: _motion, ...metadata } = player
      Object.assign(previous, metadata)
    }
  }
  for (const id of worldFrame.remotes.keys()) if (!present.has(id)) { worldFrame.remotes.delete(id); remoteMotion.delete(id) }
  const previous = usePlaygroundStore.getState().world
  const players = sameProfiles(previous.players, world.players) ? previous.players : world.players
  const groups = stableList(previous.groups, world.groups), contacts = stableList(previous.contacts, world.contacts)
  const messages = stableList(previous.messages, world.messages), matches = stableList(previous.matches, world.matches)
  if (players !== previous.players || groups !== previous.groups || contacts !== previous.contacts || messages !== previous.messages || matches !== previous.matches) {
    usePlaygroundStore.setState({ world: { players, groups, contacts, messages, matches } })
  }
}
