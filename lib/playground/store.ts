import { advanceMotion, buffers, recordMotion } from './motion'
import { create } from 'zustand'
import { occupancy, type Occupancy } from './seats'
import { emptySnapshot, type Player, type Snapshot } from './types'

export const usePlaygroundStore = create(() => ({
  zone: 'courtyard' as import('./types').Zone,
  world: emptySnapshot,
  nearby: 0,
  prompt: '',
  marker: null as string | null,
}))
export const controls = { keys: new Set<string>(), x: 0, z: 0, run: false, jump: false, blocked: false, chatFocus: false }
export const worldFrame: {
  local: Player | null
  seats: Occupancy
  remotes: Map<string, Player>
  drawMinimap?: () => void
  send: ((player: Player) => void) | null
} = { local: null, seats: new Map(), remotes: new Map(), send: null }

export function receiveRemote(player: Player) {
  if (player.userId === worldFrame.local?.userId) return
  if (recordMotion(player) || !worldFrame.remotes.has(player.userId)) worldFrame.remotes.set(player.userId, player)
}
export function renderRemotes(delta: number) {
  const now = performance.now()
  for (const [id, p] of worldFrame.remotes) worldFrame.remotes.set(id, advanceMotion(p, now, delta))
  worldFrame.drawMinimap?.()
}

export function setWorld(world: Snapshot, selfId?: string) {
  worldFrame.seats = occupancy(world.players)
  const present = new Set<string>()
  for (const player of world.players) {
    if (player.userId === selfId) continue
    present.add(player.userId)
    receiveRemote(player)
  }
  for (const id of worldFrame.remotes.keys())
    if (!present.has(id)) {
      worldFrame.remotes.delete(id)
      buffers.delete(id)
    }
  const previous = usePlaygroundStore.getState().world
  const signature = (people: Player[]) =>
    JSON.stringify(
      people.map(({ userId, displayName, gender, level, petType, petNickname, seatId, stylePrefs, zone }) => [
        zone,
        userId,
        displayName,
        gender,
        level,
        petType,
        petNickname,
        seatId,
        stylePrefs,
      ])
    )
  usePlaygroundStore.setState({
    world: {
      ...world,
      players: signature(previous.players) === signature(world.players) ? previous.players : world.players,
    },
  })
}
