import { create } from 'zustand'
import { emptySnapshot, type Player, type Snapshot } from './types'

export const usePlaygroundStore = create(() => ({ world: emptySnapshot, nearby: 0, prompt: '', marker: null as string | null }))
export const controls = { keys: new Set<string>(), x: 0, z: 0, run: false, jump: false, blocked: false, chatFocus: false }
export const worldFrame: { local: Player | null; remotes: Map<string, Player>; send: ((player: Player) => void) | null } = { local: null, remotes: new Map(), send: null }

export function setWorld(world: Snapshot) {
  for (const player of world.players) worldFrame.remotes.set(player.userId, player)
  for (const id of worldFrame.remotes.keys()) if (!world.players.some(player => player.userId === id)) worldFrame.remotes.delete(id)
  const previous = usePlaygroundStore.getState().world
  const signature = (people: Player[]) => JSON.stringify(people.map(({ userId, displayName, gender, level, petId }) => [userId, displayName, gender, level, petId]))
  usePlaygroundStore.setState({ world: { ...world, players: signature(previous.players) === signature(world.players) ? previous.players : world.players } })
}
