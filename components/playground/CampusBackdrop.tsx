import { beds, lamps, trees, plazaRadius, campusPaths } from '@/lib/playground/collision'
import { CampusKit, cream, gold, steel, tau, wood } from './campusKit'

export function lantern(k: CampusKit, x: number, y: number, z: number) {
  k.add('taper', [x, y, z], [0.53, 0.72, 0.53], '#ffeab3', 'glow', [Math.PI, 0, 0])
  for (const s of [-1, 1]) k.line([x + s * 0.17, y - 0.36, z], [x + s * 0.265, y + 0.36, z], 0.055)
  k.add('cone', [x, y + 0.5, z], [0.8, 0.33, 0.8], steel, 'iron')
  k.post(x, y - 0.38, z, 0.53, 0.12)
  k.post(x, y + 0.66, z, 0.1, 0.18, gold)
  k.light(x, y, z, 2.95)
}

export function flowers(k: CampusKit, x: number, z: number, y: number, r: number, n: number) {
  for (let i = 0; i < n; i++) {
    const a = k.rand() * tau,
      d = Math.sqrt(k.rand()) * r,
      u = x + Math.sin(a) * d,
      v = z + Math.cos(a) * d,
      h = 0.18 + k.rand() * 0.24
    k.add('leaf', [u, y + h * 0.42, v], [0.19, h, 0.19], '#4b873a', 'foliage')
    k.add('leaf', [u, y + h, v], [0.19, 0.13, 0.19], ['#ffcf47', '#f56c63', '#fff5d4', '#cf90dd'][i % 4])
  }
}

function tree(k: CampusKit, x: number, z: number, i: number) {
  const pink = i % 4 === 1 || i === 22,
    slim = i % 5 === 3,
    birch = i % 5 === 2
  const h = i === 0 ? 1.56 : 0.87 + k.rand() * 0.32
  k.ao(x, z, 5 * h, 4 * h)
  k.add('taper', [x, h * 2.3, z], [0.8 * h, 4.6 * h, 0.8 * h], birch ? '#e6ddc6' : '#81543d', 'plain')
  if (birch)
    for (let j = 0; j < 9; j++) k.post(x, h * (0.25 + j * 0.36), z, (0.81 - j * 0.022) * h, 0.065, '#63564b', 'plain')
  for (let j = 0; j < (slim ? 5 : 12); j++) {
    const a = j * 2.4,
      d = slim ? 0.14 : (1 - j / 16) * 2.34 * h
    const u = x + Math.cos(a) * d,
      v = z + Math.sin(a) * d,
      y = (slim ? 3.1 + j * 1.2 : 4.05 + j * 0.28) * h
    if (j < 5 && !slim) k.line([x, h * 2.65, z], [u, y, v], 0.28 * h, '#73523a', 'plain')
    const w = (slim ? 2.4 - j * 0.33 : 3.66 + k.rand() - 0.09 * j) * h
    const palette = pink
      ? ['#d47474', '#f39494', '#ffa9a8', '#ffc0ad']
      : slim
        ? ['#244f39', '#316648', '#497d42', '#639747']
        : ['#34693c', '#53863d', '#77a442', '#97b952']
    k.add(
      slim ? 'cone' : 'crown',
      [u, y, v],
      slim ? [w * 1.65, 3.75 * h, w * 1.65] : [w, w * 0.63, w * 0.95],
      palette[Math.min(3, Math.floor(j / (slim ? 1.4 : 3)))],
      'foliage',
      slim ? [0, a, 0] : [k.rand(), a, 0.17]
    )
    if (!slim)
      for (let q = 0; q < 7; q++) {
        const b = q * 2.4
        k.add(
          'leaf',
          [u + w * 0.39 * Math.sin(b), y + w * (k.rand() - 0.35) * 0.37, v + w * 0.39 * Math.cos(b)],
          [w * 0.43, w * 0.4, w * 0.46],
          palette[Math.min(3, Math.floor(j / 3) + (q % 2))],
          'foliage',
          [b, a, 0.1]
        )
      }
  }
  if (pink)
    for (let j = 0; j < 90; j++) {
      const a = k.rand() * tau,
        d = k.rand() * 4.2
      k.add('leaf', [x + Math.sin(a) * d, 0.027, z + Math.cos(a) * d], [0.13, 0.032, 0.075], '#ffada8', 'plain', [0, a, 0])
    }
}

function school(k: CampusKit, x: number, z: number, yaw: number, i: number) {
  k.at(x, z, yaw, () => {
    const h = 10 + 3 * (i % 3),
      facade = i % 2 ? '#fae3b6' : 'white'
    k.box(0, h / 2, 0, 24, h, 12, facade, i % 2 ? 'stone' : 'brick')
    k.ao(0, 0, 35, 24)
    for (const y of [0.46, h * 0.48, h - 0.48, h]) k.box(0, y, 0, 24.6, 0.35, 12.56, cream, 'stone')
    for (const s of [-1, 1]) {
      k.add('box', [0, h + 1.69, s * 3.45], [25.3, 0.37, 7.83], 'white', 'tile', [s * 0.48, 0, 0])
      k.box(0, h, s * 6.94, 25.35, 0.22, 0.24, steel, 'iron')
      k.post(s * 11.7, h * 0.5, 6.31, 0.2, h)
      k.post(s * 2.44, 2.3, 8.66, 0.67, 4.6, cream, 'stone')
      k.box(s * 5.6, h + 1.94, 4.75, 3.4, 2.75, 2.8, cream, 'stone')
      k.box(s * 5.6, h + 2, 6.2, 1.74, 2, 0.15, 'white', 'window')
      for (const a of [-1, 1])
        k.add('box', [s * 5.6 + a * 0.99, h + 3.6, 4.75], [2.32, 0.22, 3.39], 'white', 'tile', [0, 0, -a * 0.46])
    }
    k.box(0, 2.15, 6.1, 3.6, 4.3, 0.3, '#74442e')
    k.box(0, 4.57, 7.68, 6.3, 0.62, 4.1, cream, 'stone')
    k.box(0, 0.22, 7.68, 7, 0.44, 5, cream, 'stone')
    for (let j = -3; j <= 3; j++)
      for (let floor = 0; floor < 2; floor++) {
        if (!j && !floor) continue
        const x = j * 3.3,
          y = 2.3 + h * 0.49 * floor
        k.box(x, y, 6.05, 2.14, 2.95, 0.2, '#453d36', 'plain')
        k.box(x, y, 6.17, 1.77, 2.58, 0.07, 'white', 'window')
        k.add('post', [x, y + 1.26, 6.17], [1.77, 0.09, 1.77], 'white', 'window', [Math.PI / 2, 0, 0])
        k.add('arch', [x, y + 1.26, 6.26], [2, 2, 2], cream, 'stone')
        k.box(x, y + 0.4, 6.26, 0.105, 3.49, 0.12, cream, 'stone')
        k.box(x, y + 1.27, 6.26, 2, 0.14, 0.16, cream, 'stone')
        k.box(x, y - 1.39, 6.32, 2.53, 0.21, 0.42, cream, 'stone')
        for (const s of [-1, 1]) k.box(x + s * 1.19, y, 6.24, 0.4, 2.8, 0.19, '#30565c', 'plain')
      }
  })
}

export function backdrop(k: CampusKit) {
  trees.forEach(([x, z], i) => tree(k, x, z, i))
  for (const [x, z] of lamps) {
    k.ao(x, z, 1.8, 1.8)
    k.post(x, 1.77, z, 0.16, 3.5)
    k.post(x, 0.3, z, 0.5, 0.6)
    for (const y of [0.68, 3.18, 3.45]) k.post(x, y, z, 0.29, 0.12, gold)
    lantern(k, x, 3.79, z)
  }
  for (const [x, z] of beds) {
    k.ao(x, z, 4, 4)
    k.post(x, 0.29, z, 2.06, 0.57, cream, 'stone')
    k.post(x, 0.56, z, 2.24, 0.18, '#fff6d3', 'stone')
    k.post(x, 0.66, z, 1.91, 0.05, '#60422a', 'plain')
    flowers(k, x, z, 0.68, 0.96, 62)
  }
  for (let i = 0; i < 4; i++) {
    k.at(0, 0, (i * Math.PI) / 2, () => {
      for (let j = -13; j <= 13; j++) {
        const x = j * 4
        if (i === 2 && Math.abs(x) < 6) continue
        k.box(x, 1, -52, 0.67, 2.2, 0.67, cream, 'stone')
        k.box(x, 2.18, -52, 0.89, 0.2, 0.89, cream, 'stone')
        if (j === 13 || (i === 2 && x === -8)) continue
        k.box(x + 2, 0.21, -52, 4, 0.42, 0.53, cream, 'stone')
        for (const y of [0.56, 1.71]) k.box(x + 2, y, -52, 4, 0.085, 0.085, steel, 'iron')
        for (let a = 1; a < 11; a++) k.post(x + a * 0.36, 1.1, -52, 0.075, 1.7)
        k.add('bevel', [x + 2, 0.85, -53.2], [4.1, 1.81, 1.69], '#41753d', 'foliage')
      }
      for (let j = -2; j <= 2; j++) school(k, j * 29, -65 - k.rand() * 10, 0, i + j + 3)
      for (let j = 0; j < 55; j++) {
        const x = k.rand() * 186 - 93,
          z = -55 - k.rand() * 44,
          h = 6 + k.rand() * 15
        k.post(x, h * 0.29, z, 0.77, h * 0.58, wood, 'plain')
        if (j % 3)
          for (let layer = 0; layer < 4; layer++) {
            const w = (0.58 - layer * 0.093) * h
            k.add(
              'cone',
              [x, h * (0.42 + layer * 0.16), z],
              [w, h * 0.46, w],
              ['#245442', '#327054', '#428055', '#72a353'][layer],
              'foliage',
              [0, layer, 0]
            )
          }
        else
          for (let n = 0; n < 6; n++)
            k.add(
              'crown',
              [x + Math.sin(n * 2.4) * 2.6, h * 0.62 + n * 0.63, z + Math.cos(n * 2.4) * 2.6],
              [7, 5.4, 6],
              n < 3 ? '#4b834b' : '#85ab51',
              'foliage'
            )
      }
      for (let j = -3; j <= 3; j++)
        k.add(
          'crown',
          [j * 34, -9, -105 - k.rand() * 12],
          [86, 46 + k.rand() * 32, 75],
          j % 2 ? '#689557' : '#58826b',
          'plain'
        )
    })
  }
  for (const side of [-1, 1])
    k.at(side * 9, side > 0 ? 20 : 31, side * 0.25, () => {
      k.box(0, 0.041, 0, 3.5, 0.06, 2.6, 'white', 'plaid')
      for (const s of [-1, 1]) {
        k.add('bevel', [s * 1, 0.19, 0.46], [0.89, 0.26, 0.64], s > 0 ? gold : cream, 'plain', [0, s * 0.2, 0])
        k.box(0.12, 0.11 + s * 0.04, -0.37, 0.65, 0.075, 0.47, s > 0 ? '#52888a' : cream, 'plain', s * 0.18)
      }
      for (let j = -6; j <= 6; j++) {
        const x = j * 0.55,
          z = -3.9 + j * j * 0.046
        flowers(k, x, z, 0.06, 0.43, 13)
        k.post(x, 0.1, z + 0.44, 0.46, 0.17, cream, 'stone')
      }
      for (let j = 0; j < 6; j++)
        k.add('disk', [-side * (2.3 + j * 0.69), 0.035, 0.4 * Math.sin(j)], [0.65, 0.067, 0.48], cream, 'stone')
      for (const s of [-1, 1]) {
        k.post(s * 2.55, 0.42, -1.53, 0.25, 0.86, wood, 'oak')
        k.post(s * 2.55, 0.99, -1.53, 0.27, 0.31, cream, 'glow')
        k.light(s * 2.55, 1, -1.53, 1.7)
      }
    })
  for (let i = 0; i < 4900; i++) {
    const x = k.rand() * 100 - 50,
      z = k.rand() * 100 - 50
    if (
      Math.hypot(x, z) < plazaRadius ||
      campusPaths.some((p) => Math.abs(x - p.x) < p.width / 2 + 0.3 && Math.abs(z - p.z) < p.length / 2 + 0.3) ||
      Math.hypot((x + 14) / 8, (z + 30) / 6) < 1.1
    )
      continue
    k.add('leaf', [x, 0.063, z], [0.095, 0.12 + k.rand() * 0.18, 0.07], i % 2 ? '#709b37' : '#a5bd4c', 'foliage', [
      0,
      i,
      0.38,
    ])
    if (i % 31 === 0) flowers(k, x, z, 0, 0.52, 6)
  }
}
