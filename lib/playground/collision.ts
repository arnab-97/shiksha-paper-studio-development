import type { CampusGroup, Point } from './types'

export const bounds = 27
export const gameDoor: Point = [14, 0, -6]
export const gazebo = [-17, -16] as const
export const plazaRadius = 8.25
export const campusPaths = [
  { x: 0, z: 17, width: 6.1, length: 22 },
  { x: 0, z: -17, width: 5.25, length: 22 },
  { x: -17, z: 0, width: 22, length: 4.5 },
  { x: 17, z: 0, width: 22, length: 4.5 },
  { x: 14, z: -4.6, width: 3.7, length: 8.3 },
] as const
export const slots: Point[] = [[-11, 0, 7], [-19, 0, 7], [11, 0, 8], [19, 0, 10], [-13, 0, -9], [-20, 0, -8], [-13, 0, -17], [5, 0, -17]]
export const trees = [[-6, -21], [-18, -23], [-24, -19], [-24, -2], [-24, 14], [-20, 20], [-9, 20], [7, 20], [18, 20], [24, 16], [23, 1], [23, -19], [18, -23], [8, -22], [-8, -11], [8, 10], [-7, 11], [-6, -16]] as const
export const benches = [[-5.4, 5.3], [5.4, 5.3], [-5.4, -5.3], [5.4, -5.3], [-3.9, 13], [3.9, 13]] as const

export function clearAt(x: number, z: number, groups: CampusGroup[]) {
  if (Math.abs(x) > bounds || Math.abs(z) > bounds || Math.hypot(x, z) < 3.15) return false
  if (x > 8.75 && x < 19.25 && z > -17.5 && z < -7.65) return false
  if (Math.hypot(x - gazebo[0], z - gazebo[1]) < 2.4) return false
  if (trees.some(([tx, tz]) => Math.hypot(x - tx, z - tz) < 0.94)) return false
  if (benches.some(([bx, bz]) => Math.abs(x - bx) < 1.35 && Math.abs(z - bz) < 0.64)) return false
  return !groups.some(group => { const p = slots[group.slot]; return p && Math.hypot(x - p[0], z - p[2]) < 1.33 })
}

export function nearestSlot(position: Point, groups: CampusGroup[], seats: number) {
  const occupied = new Set(groups.map(group => group.slot))
  return slots.map((point, slot) => ({ slot, distance: Math.hypot(position[0] - point[0], position[2] - point[2]) }))
    .filter(({ slot }) => {
      if (occupied.has(slot)) return false
      const [x, , z] = slots[slot]
      if (!clearAt(x, z, groups)) return false
      return Array.from({ length: seats }, (_, i) => {
        const [cx, , cz] = chairPose({ slot, seats }, i).position
        return [-.35, .35].every(dx => [-.35, .35].every(dz => clearAt(cx + dx, cz + dz, groups)))
      }).every(Boolean)
    }).sort((a, b) => a.distance - b.distance)[0]?.slot
}

export function chairPose(group: Pick<CampusGroup, 'slot' | 'seats'>, seat: number) {
  const center = slots[group.slot]
  const angle = seat * 2 * Math.PI / group.seats
  return { position: [center[0] + Math.sin(angle) * 1.8, 0.36, center[2] + Math.cos(angle) * 1.8] as Point, rotationY: angle + Math.PI }
}
