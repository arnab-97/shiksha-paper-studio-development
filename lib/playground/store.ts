import { create } from 'zustand'
import { emptySnapshot, type Player, type Snapshot } from './types'

export const usePlaygroundStore = create(() => ({ world: emptySnapshot, nearby: 0, prompt: '', marker: null as string | null }))
export const controls = { keys: new Set<string>(), x: 0, z: 0, run: false, jump: false, blocked: false, chatFocus: false }
export const worldFrame: { local: Player | null; remotes: Map<string, Player>; send: ((player: Player) => void) | null } = { local: null, remotes: new Map(), send: null }

export function setWorld(world: Snapshot, selfId?: string) {
  const present = new Set<string>()
  for (const player of world.players) {
    if (player.userId === selfId) continue
    present.add(player.userId)
    worldFrame.remotes.set(player.userId, player)
  }
  for (const id of worldFrame.remotes.keys()) if (!present.has(id)) worldFrame.remotes.delete(id)
  const previous = usePlaygroundStore.getState().world
  const signature = (people: Player[]) => JSON.stringify(people.map(({ userId, displayName, gender, level, petType, petNickname }) => [userId, displayName, gender, level, petType, petNickname]))
  usePlaygroundStore.setState({ world: { ...world, players: signature(previous.players) === signature(world.players) ? previous.players : world.players } })
}
