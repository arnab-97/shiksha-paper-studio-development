import { arcade, benches, chairPose, clearAt, slots } from './collision.ts'
import { distance, type CampusGroup, type Player, type Point } from './types.ts'

export type Seat = {
  seatId: string
  section: string
  groupId: string | null
  index: number
  position: Point
  rotationY: number
}
export type Claim = { userId: string; claimedAt: number }
export type Occupancy = Map<string, Claim>
export function precedes(a: Claim, b: Claim) {
  return a.claimedAt < b.claimedAt || (a.claimedAt === b.claimedAt && a.userId < b.userId)
}
export function occupancy(players: Iterable<Player>): Occupancy {
  const result: Occupancy = new Map()
  for (const p of players) {
    if (!p.seatId) continue
    const next = { userId: p.userId, claimedAt: p.claimedAt ?? 0 }
    const prev = result.get(p.seatId)
    if (!prev || precedes(next, prev)) result.set(p.seatId, next)
  }
  return result
}

const rows: Seat[] = []
function row(section: string, x: number, z: number, yaw: number, curve = 0) {
  for (let i = -1; i <= 1; i++) {
    const u = i * 1.12,
      v = Math.abs(i) * curve
    rows.push({
      seatId: section + ':seat-' + (i + 1),
      section,
      index: i + 1,
      groupId: null,
      position: [x + u * Math.cos(yaw) + v * Math.sin(yaw), 0.36, z - u * Math.sin(yaw) + v * Math.cos(yaw)],
      rotationY: yaw - i * curve * 1.8,
    })
  }
}
benches.forEach(([x, z], i) => row('bench:plaza-' + i, x, z, Math.atan2(-x, -z), 0.09))
row('gazebo', -28, -26.6, 0)
row('bench:pergola-north', 26, 9, 0)
row('bench:pergola-south', 26, 15, Math.PI)
const [ax, az, angle] = arcade
row(
  'bench:arcade',
  ax - 6.5 * Math.cos(angle) + 7 * Math.sin(angle),
  az + 6.5 * Math.sin(angle) + 7 * Math.cos(angle),
  angle + 0.38
)
for (let i = 0; i < 12; i++) {
  const a = (i * Math.PI) / 6
  rows.push({
    seatId: 'bench:oak:seat-' + i,
    section: 'bench:oak',
    index: i,
    groupId: null,
    position: [-35 + 2 * Math.sin(a), 0.36, 24 + 2 * Math.cos(a)],
    rotationY: a,
  })
}
export const benchSeats: readonly Seat[] = rows
export function chairs(group: CampusGroup): Seat[] {
  const section = 'group:' + group.id
  return Array.from({ length: group.seats }, (_, index) => ({
    ...chairPose(group, index),
    index,
    section,
    groupId: group.id,
    seatId: section + ':chair-' + index,
  }))
}
export const lounge: Seat[] = [
  [4.7, 5, Math.PI],
  [6, 5, Math.PI],
  [7.3, 5, Math.PI],
  [3, 2.6, Math.PI / 2],
  [9, 2.6, -Math.PI / 2],
].map(([x, z, rotationY], index) => ({
  position: [x, 0.36, z],
  rotationY,
  index,
  section: index < 3 ? 'sofa' : 'bag' + index,
  seatId: 'arcade:' + (index < 3 ? 'sofa-' : 'bag-') + (index + 1),
  groupId: null,
}))
export function seatsFor(groups: CampusGroup[]) {
  return [...benchSeats, ...groups.flatMap(chairs), ...lounge]
}
export function nearbySeats(position: Point, groups: CampusGroup[], zone: Player['zone'] = 'courtyard') {
  const table = zone === 'courtyard' && groups.find((g) => distance(position, slots[g.slot]) <= 5)
  const options = zone === 'game_zone' ? lounge : table ? chairs(table) : benchSeats
  const sorted = [...options].sort((a, b) => distance(position, a.position) - distance(position, b.position))
  const nearest = sorted[0]
  if (!table && distance(position, nearest.position) > 2.55) return []
  return sorted.filter((s) => s.section === nearest.section)
}
export function seatOption(player: Player, groups: CampusGroup[], taken: Occupancy) {
  if (player.seatId) return { label: 'Leave seat', seat: null }
  const options = nearbySeats(player.position, groups, player.zone)
  if (!options.length) return null
  const table = groups.find((g) => g.id === options[0].groupId)
  if (table && !table.members.some((m) => m.id === player.userId))
    return { label: 'Request to join ' + table.name, request: table, seat: null }
  const seat = options.find((s) => !taken.has(s.seatId))
  const count = options.length
  return {
    label: seat
      ? table
        ? 'Sit at ' + table.name
        : player.zone === 'game_zone'
          ? 'Sit in lounge'
          : 'Sit on bench'
      : 'All seats occupied (' + count + '/' + count + ')',
    seat,
  }
}

// Benches are solid obstacles. Stand on the accessible side, away from the seat.
export function standPosition(seat: Seat, groups: CampusGroup[], taken: Occupancy): Point {
  const seats = seatsFor(groups)
  for (const r of [1.12, 1.55, 2.4, 3.2, 4.2]) {
    for (let i = 0; i < 16; i++) {
      const a = seat.rotationY + (seat.groupId ? Math.PI : 0) + (i * Math.PI) / 8
      const pos: Point = [seat.position[0] + Math.sin(a) * r, 0, seat.position[2] + Math.cos(a) * r]
      if (
        clearAt(pos[0], pos[2], groups, seat.seatId.startsWith('arcade:') ? 'game_zone' : 'courtyard') &&
        !seats.some((s) => taken.has(s.seatId) && distance(s.position, pos) < 0.85)
      )
        return pos
    }
  }
  return [0, 0, 25]
}
