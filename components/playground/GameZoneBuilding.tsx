import { arcade } from '@/lib/playground/collision'
import { bench, CampusKit, cream, garland, steel } from './campusKit'

export function gameZone(k: CampusKit) {
  const cyan = '#4cebe5',
    amber = '#ff984c',
    violet = '#c585ff'
  k.at(arcade[0], arcade[1], arcade[2], () => {
    k.ao(0, 0, 24, 19)
    k.box(0, 0.26, 0, 15, 0.5, 11, cream, 'stone')
    k.box(0, 3, -4.9, 15, 5.4, 1, '#233056', 'plain')
    for (const s of [-1, 1]) {
      k.box(s * 5.15, 3, 0, 4.7, 5.4, 10.6, '#353471', 'plain')
      k.add('bevel', [s * 6.86, 3, 5.4], [1, 5.35, 0.6], '#127679', 'plain')
      for (const x of [2.93, 6.35, 7.43]) k.box(s * x, 3, 5.62, 0.105, 5.5, 0.16, x === 6.35 ? violet : cyan, 'neon')
      k.sign(
        s * 4.64,
        2.95,
        5.34,
        2.6,
        3.65,
        s === -1 ? ['★', 'QUIZ', 'CLUB', '01'] : ['✦', 'ARENA', 'PLAY', '02'],
        s === -1 ? '#7944a3' : '#116969',
        s === -1 ? '#ffe991' : '#a5fff1'
      )
      k.box(s * 1.4, 2.76, 5.19, 2.73, 4.54, 0.055, 'white', 'glass')
      k.post(s * 0.24, 2.25, 5.32, 0.1, 0.84)
      k.box(s * 2.77, 2.6, 5.3, 0.18, 4.55, 0.23, amber, 'neon')
    }
    k.box(0, 5.6, 0, 15.8, 0.55, 11.9, '#13858c', 'plain')
    k.box(0, 5.94, 0, 16, 0.22, 12, 'white', 'tile')
    k.box(0, 5.33, 5.96, 15.8, 0.14, 0.19, cyan, 'neon')
    k.box(0, 6.28, 5.76, 12.72, 3.05, 0.68, '#1d183e', 'plain')
    k.sign(0, 6.28, 6.12, 12.5, 2.87, ['GAME ZONE'], '#241c52', '#fff2a5')
    for (const y of [4.76, 7.8]) k.box(0, y, 6.13, 12.65, 0.085, 0.1, y > 6 ? amber : violet, 'neon')
    for (let i = 0; i < 3; i++) {
      k.box(0, 0.09 + i * 0.145, 6.38 - i * 0.42, 7 - i * 0.4, 0.18 + i * 0.145, 1.75, cream, 'stone')
      k.box(0, 0.13 + i * 0.145, 7.27 - i * 0.42, 6.9 - i * 0.4, 0.04, 0.04, cyan, 'neon')
    }
    k.box(0, 0.48, 5.87, 4, 0.04, 1, '#22314d', 'plain')
    k.sign(0, 0.12, 9, 4.5, 1.24, ['[E]  Enter Game Zone'], '#104858', '#bcfff9', 0, true)
    for (const s of [-1, 1]) k.box(0, 0.116, 9 + s * 0.66, 4.6, 0.045, 0.07, cyan, 'neon')
    for (let i = -1; i <= 1; i++) {
      const x = i * 1.63
      k.box(x, 1.79, 2, 1.3, 2.65, 1.15, i ? '#453864' : '#23415a', 'plain')
      k.box(x, 2.29, 2.59, 1.1, 0.93, 0.05, i ? violet : cyan, 'neon')
      k.box(x, 1.57, 2.74, 1.38, 0.21, 0.56, steel, 'iron')
      k.post(x - 0.34, 1.82, 2.85, 0.08, 0.34)
      k.add('crown', [x - 0.34, 2, 2.85], [0.18, 0.18, 0.18], amber, 'neon')
      k.box(x, 3.06, 2.6, 1.3, 0.2, 0.1, amber, 'neon')
    }
    k.add('bevel', [8.8, 1.62, 4.8], [2.1, 3.24, 1.45], '#c34d46', 'plain')
    k.ao(8.8, 4.8, 4, 3)
    k.sign(8.8, 2.84, 5.55, 1.85, 0.49, ['SNACKS'], '#983142', '#ffea93')
    k.box(8.6, 1.79, 5.55, 1.38, 1.52, 0.1, '#263456', 'plain')
    for (let i = 0; i < 12; i++)
      k.post(
        8.11 + (i % 4) * 0.33,
        1.32 + Math.floor(i / 4) * 0.46,
        5.65,
        0.21,
        0.34,
        [cyan, violet, amber, '#fff2ae'][i % 4],
        'neon'
      )
    k.box(9.55, 1.88, 5.58, 0.27, 0.63, 0.09, cyan, 'neon')
    k.box(8.8, 0.58, 5.55, 1.32, 0.35, 0.17, steel, 'iron')
    bench(k, -6.5, 7, 0.38)
    for (const x of [-9, 9]) k.post(x, 2.2, 8, 0.12, 4.4)
    garland(k, [-9, 4.4, 8], [9, 4.4, 8], 21, true)
  })
  for (const [x, z] of [
    [13, -5],
    [22, -8],
    [32, -9],
  ])
    k.post(x, 2.35, z, 0.15, 4.7)
  garland(k, [13, 4.7, -5], [22, 4.7, -8], 12)
  garland(k, [22, 4.7, -8], [32, 4.7, -9], 13)
}
