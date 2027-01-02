import type { CampusGroup, Point } from './types'

export const bounds = 50
export const arcade = [26, -22, -0.52] as const
export const gameDoor: Point = [arcade[0] + 9 * Math.sin(arcade[2]), 0, arcade[1] + 9 * Math.cos(arcade[2])]
export const gazebo = [-28, -24] as const
export const plazaRadius = 12
export const campusPaths = [
  { x: 0, z: 30, width: 8, length: 42 },
  { x: 0, z: -30, width: 6, length: 42 },
  { x: -30, z: 0, width: 42, length: 4 },
  { x: 30, z: 0, width: 42, length: 5 },
  { x: 0, z: 25, width: 18, length: 8 },
  { x: 21.5, z: -8, width: 5, length: 16 },
  { x: 19, z: 8, width: 3, length: 14 },
  { x: -28, z: -12, width: 3.6, length: 24 },
  { x: -25.5, z: -29, width: 7, length: 3 },
  { x: -3, z: -29, width: 7, length: 3 },
  { x: -28, z: -27, width: 3, length: 5 },
]
export const slots: Point[] = [
  [-16, 0, 6],
  [-26, 0, 6],
  [-36, 0, 6],
  [-16, 0, 15.75],
  [-26, 0, 15.75],
  [-36, 0, 15.75],
  [-16, 0, -4],
  [-26, 0, -4],
  [-36, 0, -4],
  [-21, 0, 24],
]
export const trees = [
  [-35, 24],
  [-44, 12],
  [-44, -5],
  [-42, -23],
  [-35, -36],
  [-20, -42],
  [-7, -40],
  [8, -36],
  [17, -43],
  [37, -33],
  [44, -17],
  [39, -5],
  [44, 7],
  [39, 22],
  [28, 33],
  [17, 40],
  [-16, 40],
  [-32, 36],
  [-44, 31],
  [-16, 32],
  [17, 33],
  [-24, 25.5],
  [20, 26],
  [-39, 44],
  [41, 42],
  [-44, -44],
  [44, -44],
] as const
export const benches = [
  [-6, 6],
  [6, 6],
  [-6, -6],
  [6, -6],
] as const
export const lamps = [
  [-5, 18],
  [5, 18],
  [-4.6, 39.8],
  [4.6, 39.8],
  [-5, 44],
  [5, 44],
  [-14, 3],
  [14, 3],
  [-4, -18],
  [4, -18],
  [-32, -17],
  [33, 4],
] as const
export const beds = [
  [-8.5, 7.5],
  [8.5, 7.5],
  [-8.5, -7.5],
  [8.5, -7.5],
  [-6.6, 46],
  [6.6, 46],
] as const

export function pondRadius(angle: number) {
  return 1 + 0.09 * Math.cos(3 * angle) + 0.055 * Math.sin(5 * angle)
}

// Keep decorative elevations local to rendering so jumps and seats retain their network coordinates.
export function surfaceHeight(x: number, z: number) {
  if (Math.abs(z + 29) < 1.6 && Math.abs(x + 14) < 9) return 0.12 + 1.2 * (1 - ((x + 14) / 9) ** 2)
  const r = Math.hypot(x + 28, z + 24)
  if (r < 5.5) return r < 4.6 ? 0.48 : r < 5 ? 0.32 : 0.16
  return 0
}

const obstacles = [
  [8.5, 14, 2, 0.6],
  [-10, 10, 1.6, 0.8],
  [-12, 12, 0.85, 0.8],
  [-12, 23, 0.9, 0.7],
  [13, 40, 4.5, 1.9],
  [26, 9, 3.4, 0.75],
  [26, 15, 3.4, 0.75],
  [35, 11, 3.6, 3.6],
  [6, 39, 0.8, 0.7],
  [-6, 39, 0.9, 0.65],
  [-5.4, 14, 0.6, 0.6],
  [-28, -26.6, 2.3, 0.8],
  [31.25, -13.5, 1.6, 1.5],
]
export const stations = [
  ['Brain Sprint Duel', -12, -10, 0],
  ['Connect Four', -15, 0, Math.PI / 2],
  ['Typing Rally', -5, -10, 0],
  ['Math Tug-of-War', 12, -10, 0],
  ['Memory Card Match', 15, 0, -Math.PI / 2],
  ['Word Scramble', 12, 10, Math.PI],
  ['Draw & Guess', -12, 10, Math.PI],
  ['Trophies', 1, -12, 0],
] as const
export function stationAt([x, , z]: Point) {
  return stations.findIndex(([, a, b]) => Math.hypot(x - a, z - b) < 3.5)
}
export function clearAt(x: number, z: number, groups: CampusGroup[], zone: import('./types').Zone = 'courtyard') {
  if (zone === 'game_zone')
    return (
      Math.abs(x) < 17.55 &&
      Math.abs(z) < 13.55 &&
      !stations.some(
        ([, a, b, r]) =>
          Math.abs(x - a) < (Math.abs(Math.sin(r)) > 0.5 ? 1.28 : 2.15) &&
          Math.abs(z - b) < (Math.abs(Math.sin(r)) > 0.5 ? 2.15 : 1.28)
      ) &&
      !(Math.abs(x - 6) < 2.6 && Math.abs(z - 5) < 1.15) &&
      !(Math.abs(x - 6) < 1.7 && Math.abs(z - 2.65) < 1) &&
      ![3, 9].some((a) => Math.hypot(x - a, z - 2.6) < 1.1) &&
      !(Math.abs(x) > 15.4 && Math.abs(z) > 10.6)
    )
  if (Math.abs(x) > bounds || Math.abs(z) > bounds || Math.hypot(x, z) < 3.7) return false
  const dx = x - arcade[0],
    dz = z - arcade[1],
    c = Math.cos(arcade[2]),
    s = Math.sin(arcade[2])
  if (Math.abs(dx * c - dz * s) < 7.9 && Math.abs(dx * s + dz * c) < 6.1) return false
  const u = (x + 14) / 7,
    v = (z + 30) / 5
  if (Math.abs(z + 29) > 1.4 && Math.hypot(u, v) < pondRadius(Math.atan2(v, u)) + 0.07) return false
  for (const side of [-1, 1]) {
    if (Math.hypot(x - side * 4.55, z - 10.65) < 0.54 || Math.hypot(x - side * 4.55, z - 12.36) < 0.8) return false
    if (Math.hypot(x - side * 3.4, z + 10.65) < 0.54 || Math.hypot(x - side * 3.4, z + 12.36) < 0.8) return false
    for (const dir of [-1, 1]) {
      if (Math.hypot(x - side * 10.65, z - dir * 3.4) < 0.54 || Math.hypot(x - side * 12.36, z - dir * 3.4) < 0.8)
        return false
    }
  }
  if (Math.abs(z - 48) < 1.1 && Math.abs(x) > 3.8) return false
  if (Math.abs(z + 29) < 1.76 && Math.abs(z + 29) > 1.16 && Math.abs(x + 14) < 8.85) return false
  if (
    Math.abs(Math.abs(z - 12) - 4) < 0.49 &&
    Math.abs(x - 26) < 5 &&
    Math.abs((x - 26) / 4.5 - Math.round((x - 26) / 4.5)) < 0.11
  )
    return false
  if (obstacles.some(([a, b, w, h]) => Math.abs(x - a) < w && Math.abs(z - b) < h)) return false
  if (trees.some(([a, b], i) => Math.hypot(x - a, z - b) < (i ? 0.9 : 2.8))) return false
  if (lamps.some(([a, b]) => Math.hypot(x - a, z - b) < 0.55) || beds.some(([a, b]) => Math.hypot(x - a, z - b) < 1.32))
    return false
  if (benches.some(([a, b]) => Math.abs((x - a) * a + (z - b) * b) < 6 && Math.abs((x - a) * b - (z - b) * a) < 18))
    return false
  return !groups.some((group) => {
    const p = slots[group.slot]
    return p && Math.hypot(x - p[0], z - p[2]) < 1.33
  })
}

export function nearestSlot(position: Point, groups: CampusGroup[], seats: number, slotLimit = slots.length) {
  const occupied = new Set(groups.map((group) => group.slot))
  return slots
    .map((point, slot) => ({ slot, distance: Math.hypot(position[0] - point[0], position[2] - point[2]) }))
    .filter(({ slot }) => {
      if (slot >= slotLimit || occupied.has(slot)) return false
      const [x, , z] = slots[slot]
      if (!clearAt(x, z, groups)) return false
      return Array.from({ length: seats }, (_, i) => {
        const [cx, , cz] = chairPose({ slot, seats }, i).position
        return [-0.35, 0.35].every((dx) => [-0.35, 0.35].every((dz) => clearAt(cx + dx, cz + dz, groups)))
      }).every(Boolean)
    })
    .sort((a, b) => a.distance - b.distance)[0]?.slot
}

export function chairPose(group: Pick<CampusGroup, 'slot' | 'seats'>, seat: number) {
  const center = slots[group.slot]
  const angle = (seat * 2 * Math.PI) / group.seats
  return {
    position: [center[0] + Math.sin(angle) * 1.8, 0.36, center[2] + Math.cos(angle) * 1.8] as Point,
    rotationY: Math.atan2(-Math.sin(angle), -Math.cos(angle)),
  }
}
