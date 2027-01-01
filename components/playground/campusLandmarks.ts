import { benches, gazebo, pondRadius, surfaceHeight } from '@/lib/playground/collision'
import { bench, CampusKit, cream, garland, gold, steel, tau, wood } from './campusKit'
import { flowers, lantern } from './CampusBackdrop'

export function plaza(k: CampusKit) {
  k.ao(0, 0, 11, 11)
  for (const [y, w, h, c] of [
    [0.16, 6.9, 0.32, '#cbbb97'],
    [0.36, 6.63, 0.21, '#9a9e73'],
    [0.54, 6.52, 0.26, cream],
    [0.71, 6.85, 0.14, '#fff3d5'],
    [1.02, 1.3, 0.6, cream],
    [1.53, 0.82, 0.62, '#ead6ad'],
    [1.84, 1.3, 0.18, '#a9af80'],
    [2.12, 2.92, 0.19, cream],
    [2.58, 0.59, 0.88, cream],
    [3.11, 1.56, 0.13, cream],
  ] as const)
    k.add('disk', [0, y, 0], [w, h, w], c, 'stone')
  for (const [y, w, h] of [
    [1.95, 2.77, 0.29],
    [2.98, 1.47, 0.31],
    [1.28, 1.26, 0.51],
  ])
    k.add('taper', [0, y, 0], [w, h, w], cream, 'stone', [Math.PI, 0, 0])
  for (let i = 0; i < 48; i++) {
    const a = (tau * i) / 48
    k.add('bevel', [3.24 * Math.sin(a), 0.82, 3.24 * Math.cos(a)], [0.42, 0.2, 0.43], i % 7 ? '#fff2d6' : '#d4d6a9', 'stone', [
      0,
      a,
      0,
    ])
  }
  for (const [x, z] of benches) bench(k, x, z, Math.atan2(-x, -z), 0.09)
  for (let i = 0; i < 4; i++)
    k.at(0, 0, (i * tau) / 4, () => {
      for (const s of [-1, 1]) {
        const x = s * (i === 0 ? 4.55 : 3.4)
        k.post(x, 0.48, 10.65, 0.26, 0.96)
        k.post(x, 0.83, 10.65, 0.32, 0.106, gold)
        k.add('crown', [x, 1.01, 10.65], [0.32, 0.28, 0.32], steel, 'iron')
        k.ao(x, 10.65, 1.45, 1.45)
        k.post(x, 0.28, 12.36, 0.61, 0.56, cream, 'stone')
        k.add('taper', [x, 0.67, 12.36], [1.13, 0.53, 1.13], cream, 'stone', [Math.PI, 0, 0])
        k.add('crown', [x, 1.34, 12.36], [1.27, 1.24, 1.27], '#55832d', 'foliage')
      }
    })
}

export function gate(k: CampusKit) {
  for (const s of [-1, 1]) {
    const x = s * 5
    k.ao(x, 48, 4, 4)
    k.box(x, 2.45, 48, 1.66, 4.9, 1.66, 'white', 'brick')
    for (const y of [0.4, 4.42, 4.95]) k.box(x, y, 48, 1.99, y < 1 ? 0.8 : 0.29, 1.99, cream, 'stone')
    lantern(k, x, 5.51, 48)
    k.add('bevel', [s * 27.8, 0.86, 48], [44, 1.73, 1.36], '#396539', 'foliage')
  }
  for (const y of [3.82, 4.44]) k.add('arch', [0, y, 48], [10, 4, 3], steel, 'iron')
  for (let i = -11; i <= 11; i++) k.post(i * 0.38, 4.13 + 2 * Math.sqrt(1 - ((i * 0.38) / 5) ** 2), 48, 0.068, 0.72)
  k.sign(0, 6.01, 47.85, 5.3, 0.91, ['shiksha.studio'], '#243c3d', '#ffdb93', Math.PI)
}

export function pondAndGazebo(k: CampusKit) {
  k.at(gazebo[0], gazebo[1], Math.PI / 8, () => {
    k.ao(0, 0, 15, 15)
    for (let i = 0; i < 3; i++) {
      const d = 11 - i * 0.82
      k.add('post', [0, 0.08 + i * 0.16, 0], [d, 0.16, d], cream, 'stone')
    }
    for (let j = 0; j < 8; j++)
      k.at(0, 0, (j * tau) / 8, () => {
        k.post(0, 2.51, 4.27, 0.33, 4.14, '#ffc488', 'oak')
        for (const y of [0.68, 1, 4.08, 4.41]) k.post(0, y, 4.27, 0.52, 0.21, '#fcca90', 'oak')
        k.at(0, 0, -Math.PI / 8, () => {
          for (const y of [4.57, 1.57, 0.68]) {
            if (y < 2 && (j === 0 || j === 2)) continue
            k.box(0, y, 3.94, 3.35, 0.17, 0.22, '#feb878')
          }
          if (j !== 0 && j !== 2) for (let l = -4; l <= 4; l++) k.post(l * 0.33, 1.11, 3.94, 0.097, 0.84, '#ffca92', 'oak')
        })
      })
    k.add('cone', [0, 6.04, 0], [11.5, 3.28, 11.5], '#85504a', 'tile')
    k.add('cone', [0, 6.32, 0], [10.51, 3.19, 10.51], '#e8af90', 'tile')
    k.post(0, 8, 0, 0.15, 1, gold)
    k.add('crown', [0, 8.43, 0], [0.46, 0.59, 0.46], gold, 'iron')
    k.post(0, 4.46, 0, 0.055, 1.25)
    lantern(k, 0, 3.51, 0)
  })
  k.box(-28, 1.01, -26.6, 3.8, 0.18, 0.77, '#ffcb93')
  k.box(-28, 1.37, -26.97, 3.8, 0.76, 0.13, '#ffcb93')
  for (const x of [-29.5, -26.5]) k.post(x, 0.76, -26.6, 0.17, 0.58)
  for (let i = 0; i < 36; i++) {
    const x = -23 + i * 0.5 + 0.25,
      y = surfaceHeight(x, -29)
    k.box(x, y - 0.07, -29, 0.49, 0.14, 3.1, '#ffd099')
    for (const s of [-1, 1]) {
      const z = -29 + s * 1.5
      if (i % 3 === 0) k.post(x, y + 0.46, z, 0.15, 1.14, '#efb777', 'oak')
      if (i < 35)
        for (const h of [0.44, 1]) k.line([x, y + h, z], [x + 0.5, surfaceHeight(x + 0.5, -29) + h, z], 0.12, '#ffc789', 'oak')
    }
  }
  for (let i = 0; i < 165; i++) {
    const a = (i * tau) / 165,
      r = pondRadius(a),
      x = -14 + 7 * r * Math.cos(a),
      z = -30 + 5 * r * Math.sin(a)
    if (Math.abs(z + 29) < 1.67) continue
    const w = 0.32 + k.rand() ** 4 * 1.24
    k.add('crown', [x, 0.09, z], [w, w * 0.62, w * 0.93], i % 4 ? '#aca58b' : '#798259', 'stone', [0, a, 0.2])
    if (i % 6 === 0)
      for (let j = -2; j < 3; j++) {
        const h = 0.62 + 0.84 * k.rand()
        k.add('leaf', [x + 0.13 * j, h / 2, z], [0.093, h, 0.11], '#567538', 'foliage', [0, 0, -j * 0.17])
        if (!j) k.post(x, h, z, 0.103, 0.33, '#803e23', 'plain')
      }
  }
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4,
      x = -14 + 4.74 * Math.cos(a),
      z = -30 + 3.69 * Math.sin(a)
    if (Math.abs(z + 29) < 1.8) continue
    k.post(x, 0.154, z, 0.65, 0.036, '#639847', 'plain')
    if (i % 3 === 0)
      for (let j = 0; j < 7; j++)
        k.add(
          'leaf',
          [x + Math.sin(j) * 0.09, 0.25, z + Math.cos(j) * 0.09],
          [0.15, 0.22, 0.23],
          i % 2 ? '#ff98ab' : cream,
          'plain',
          [0.77, j, 0]
        )
  }
  for (let i = 0; i < 8; i++)
    k.add('crown', [-18 + i * 1.23, 0.06, -23.82 + Math.cos(i * 0.8) * 0.53], [1.28, 0.32, 0.94], '#dac7ae', 'stone')
  for (const x of [-14, -12.5]) {
    k.box(x, 0.22, -33, 0.65, 0.14, 0.52, wood)
    k.box(x, 0.48, -33, 0.41, 0.44, 0.4, cream, 'glow')
    k.light(x, 0.48, -33, 1.2)
  }
  k.post(-21, 1.22, -23, 0.14, 2.44, wood, 'oak')
  k.box(-21, 2.61, -23, 0.67, 0.75, 0.57, '#ffd68c')
  k.add('cone', [-21, 3.15, -23], [1.14, 0.5, 1.14], 'white', 'tile')
  k.add('post', [-21, 2.67, -22.7], [0.24, 0.05, 0.24], '#332519', 'plain', [Math.PI / 2, 0, 0])
}

export function meadow(k: CampusKit) {
  for (let j = 0; j < 12; j++) {
    const a = (j * tau) / 12
    k.at(-35, 24, a, () => {
      k.box(0, 0.55, 2, 1.11, 0.14, 0.82, '#ffbb83')
      k.post(0, 0.27, 2, 0.18, 0.54)
      k.ao(0, 2, 2.3, 1.81)
    })
    flowers(k, -38, 1 + j * 1.7, 0.02, 0.87, 12)
    flowers(k, -11.2, -5 + j * 1.65, 0.02, 0.74, 8)
  }
  k.post(-10, 1.1, 10, 0.21, 2.19, wood, 'oak')
  k.sign(-10, 1.86, 10.14, 3.45, 0.88, ['Study Meadow'], '#75412c', cream, 0.48)
  for (const s of [-1, 1]) k.line([-12 + s * 0.56, 0, 12.5], [-12 + s * 0.56, 1.75, 12], 0.14, wood, 'oak')
  k.line([-12, 0, 11.4], [-12, 1.73, 12], 0.14, wood, 'oak')
  k.box(-12, 1.04, 12.2, 1.43, 1.48, 0.12, wood)
  k.sign(-12, 1.04, 12.27, 1.29, 1.31, ['Pull up', 'a chair', '& revise!'])
  k.at(-12, 23, 1.13, () => {
    k.post(0, 0.65, 0, 0.25, 1.3, wood, 'oak')
    k.box(0, 1.76, 0, 1.63, 1.39, 0.75, '#ffce8f')
    k.box(0, 1.72, 0.39, 1.42, 0.91, 0.07, '#553b31', 'plain')
    for (let i = 0; i < 9; i++)
      k.box(
        -0.57 + i * 0.14,
        1.62,
        0.46,
        0.12,
        0.48 + k.rand() * 0.24,
        0.16,
        ['#62cabe', gold, '#d35244', '#8292dd'][i % 4],
        'plain'
      )
    k.box(0, 1.72, 0.56, 1.49, 1, 0.045, 'white', 'glass')
    k.sign(0, 2.29, 0.44, 1.58, 0.34, ['Little Free Library'])
    for (const s of [-1, 1]) k.add('box', [s * 0.47, 2.65, 0], [1.15, 0.14, 1.22], 'white', 'tile', [0, 0, -s * 0.45])
  })
}

export function hangouts(k: CampusKit) {
  for (const x of [21.5, 26, 30.5])
    for (const z of [8, 16]) {
      k.box(x, 2.02, z, 0.37, 4.04, 0.37, '#e3ad7e')
      k.ao(x, z, 1.8, 1.8)
    }
  for (const z of [8, 16]) {
    k.box(26, 4, z, 10.5, 0.36, 0.38, '#ffc489')
    garland(k, [21.5, 3.8, z], [30.5, 3.8, z], 15)
  }
  for (let j = 0; j < 14; j++) {
    const x = 21 + j * 0.77
    k.box(x, 4.3, 12, 0.24, 0.32, 9.45, '#ffc98e')
    for (let i = 0; i < 18; i++) {
      const z = 7.57 + k.rand() * 8.86,
        h = k.rand() * 1.5
      k.add('crown', [x, 4.52, z], [1.37, 0.55, 1.02], '#63883d', 'foliage')
      k.add('taper', [x, 4.31 - h * 0.5, z], [0.29, h + 0.12, 0.29], i % 2 ? '#ba78cf' : '#f79cc5', 'foliage', [Math.PI, 0, 0.09])
    }
  }
  bench(k, 26, 9, 0)
  bench(k, 26, 15, Math.PI)
  for (const [x, z, a] of [
    [21, 21, 0.37],
    [31, 24, -0.4],
    [37, 17, 0.19],
  ])
    k.at(x, z, a, () => {
      k.box(0, 0.051, 0, 4, 0.08, 2.84, 'white', 'plaid')
      for (const s of [-1, 1]) {
        k.add('bevel', [s * 1.23, 0.24, -0.54], [1.02, 0.34, 0.8], s === 1 ? gold : '#73afac')
        k.box(s * 0.23, 0.132, 0.4, 0.44, 0.048, 0.62, cream, 'plain')
      }
      k.post(1, 0.43, 0.56, 0.22, 0.69, '#5badc9')
      k.post(1, 0.8, 0.56, 0.19, 0.12)
    })
  k.box(35, 0.085, 11, 6.84, 0.17, 6.84, '#947151', 'stone')
  for (let i = 0; i < 64; i++) {
    const j = i % 8,
      row = Math.floor(i / 8),
      x = 32.2 + j * 0.8,
      z = 8.2 + row * 0.8
    k.box(x, 0.19, z, 0.8, 0.06, 0.8, (j + row) % 2 ? '#544039' : cream, 'stone')
    if (row > 1 && row < 6) continue
    const h = row === 1 || row === 6 ? 0.6 : [1, 1.12, 1.3, 1.52, 1.65, 1.3, 1.12, 1][j],
      c = row < 2 ? '#643731' : '#fff4bd'
    k.post(x, 0.31, z, 0.49, 0.17, c, 'oak')
    k.add('taper', [x, 0.34 + h * 0.35, z], [0.4, h * 0.71, 0.4], c, 'oak')
    k.add(j === 0 || j === 7 ? 'post' : 'crown', [x, 0.35 + h * 0.7, z], [0.41, 0.38, 0.41], c, 'oak')
    if (j === 4 && h > 1) {
      k.post(x, 1.84, z, 0.087, 0.39, c, 'oak')
      k.box(x, 1.87, z, 0.32, 0.08, 0.08, c)
    }
  }
  for (let i = 0; i < 9; i++)
    k.sign(
      19 + (i % 3 === 1 ? -0.47 : i % 3 === 2 ? 0.47 : 0),
      0.081,
      4 + Math.floor(((i + 1) * 2) / 3) * 1.14,
      0.94,
      1.12,
      [String(i + 1)],
      i % 2 ? '#b9866b' : '#6d9993',
      cream,
      0,
      true
    )
}
