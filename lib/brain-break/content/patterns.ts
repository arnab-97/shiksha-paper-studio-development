import { o, s, v } from './builders.ts'

export const warmUp = [
  [s('Five-rupee steps', ['step', 5, 5])], [s('Pages in threes', ['step', 2, 3], 3)], [s('The shrinking stack', ['step', 26, -4])], [s('Odd path', ['step', 1, 2], 2)], [s('Market crates', ['step', 9, 7])], [s('Lantern posts', ['step', 12, 6], 3)], [s('A step below zero', ['step', 7, -3], 4)], [s('First growing gaps', ['growing', 3, 1, 1])], [s('Coral count', ['step', 14, 8])],
  [s('Audited bundles', ['step', 4, 9]), s('Audited stairs', ['step', 40, -7], 2), s('Audited jump', ['growing', 2, 2, 1]), s('Audited checkpoints', ['step', -8, 5]), s('Audited landing', ['step', 41, -6], 3)],
]

export const rising = [
  [s('Double the paper', ['multiply', 1, 2])], [s('Threefold bloom', ['multiply', 2, 3], 2)], [s('Square tiles', ['squares', 1, 1])], [s('Cubic trays', ['cubes', 1, 1], 3)], [s('Pebble triangles', ['triangle', 1, 1])], [s('Skip-square trail', ['squares', 2, 2], 3)], [s('Every other triangle', ['triangle', 2, 2], 2)], [s('Signed multiplier', ['multiply', 3, -2])], [o('Square impostor', 'square', [16, 25, 27, 36, 49])],
  [s('Audit a doubling', ['multiply', 5, 2], 2), s('Audit a block', ['cubes', 2, 2]), s('Audit a tiled floor', ['squares', 3, 1], 4), s('Audit an atrium', ['triangle', 3, 1]), o('Audit a cubic outlier', 'cube', [8, 27, 64, 100, 125])],
]

export const scholars = [
  [s('Kite corrections', ['alternate', 4, 6, -2])], [s('Up track, down track', ['interleave', 1, 23, 3], 3)], [s('Charge alternates', ['signs', 2, 2, 1])], [s('Ferry schedules', ['interleave', 9, 42, 5], 4)], [s('Cricket practice', ['alternate', 11, 3, 7], 3)], [s('Negative first', ['signs', 3, 2, -1], 2)], [s('Two telescopes', ['interleave', 7, 31, 4])], [s('Pebbles in and out', ['alternate', 31, -8, 5])], [v('Compass turn', 'arrow', 90, 90)],
  [s('Audit a seesaw', ['alternate', 18, -5, 9], 4), s('Audit electric signs', ['signs', 1, 3, 1]), s('Audit twin lanes', ['interleave', 12, 48, 7], 2), s('Audit a braided count', ['alternate', 6, 8, -3]), v('Audit a night compass', 'moon', -90, 0)],
]

export const stretch = [
  [s('Seed pair', ['addPrevious', 2, 5], 3, true)], [s('Growing staircase', ['growing', 8, 4, 3], 3)], [s('Power of three', ['powers', 3, 0], 4, true)], [s('Reverse staircase', ['growing', 55, -3, -2])], [s('Digit-sum relay', ['digitSum', 12, 0])], [s('Two roots', ['addPrevious', 4, 7], 2)], [s('Power ladder', ['powers', 4, 1], 3, true)], [s('Opposite digits', ['digits', 2, 8, 1], 3)], [s('Digit-sum plus one', ['digitSum', 9, 1], 4)],
  [s('Audit a change in changes', ['growing', 2, 7, 2], 2), s('Audit the fifth power', ['powers', 2, 2], 3, true), s('Audit a wider seed', ['addPrevious', 3, 11]), s('Audit a digit sum', ['digitSum', 14, 2]), s('Audit shrinking additions', ['growing', 19, 10, -2], 4)],
]

export const summit = [
  [s('Past twelve', ['clock', 10, 3, 12], 3, true)], [s('Alphabet bridge', ['letters', 19, 4], 4, true)], [o('Prime witness', 'prime', [17, 23, 27, 29, 31])], [v('Four-point rotation', 'star', 90, 180)], [v('Compass matrix', 'arrow', -90, 270, true)], [o('Mirror numbers', 'palindrome', [121, 232, 345, 454, 565])], [s('The two operations', ['alternate', 34, -12, 17], 4, true)], [v('Diamond route', 'diamond', 90, 270, true)], [s('Alphabet wraps twice', ['letters', 23, 9], 3, true)],
  [o('Audit the three rule', 'multiple3', [33, 42, 52, 63, 75]), s('Audit midnight maths', ['clock', 11, 5, 12], 2, true), v('Audit a crescent grid', 'moon', 90, 180, true), s('Audit the growing gaps', ['growing', -8, 5, 4], 4, true), s('Audit the divided tracks', ['interleave', 2, 66, 9], 3, true)],
]

export const seasonal = [
  [s('Fridays in January', ['step', 1, 7], 2)], [s('Seven-second countdown', ['step', 42, -7])], [s('Midnight patrol', ['clock', 9, 1, 12], 4)], [o('A leap-year guest', 'leapYear', [2020, 2024, 2027, 2028, 2032])], [s('From the digits 2 and 7', ['addPrevious', 2, 7], 3)], [v('Lantern compass', 'diamond', -90, 180)], [s('January squares', ['squares', 4, 1], 2)], [s('Midnight clock skip', ['clock', 7, 5, 12], 3)], [v('Star-burst calendar', 'star', -90, 90, true)],
  [s('Audit the 2027 launch', ['step', 2027, 11], 3), s('Audit three-minute bells', ['step', 58, -3], 4), o('Audit the centuries', 'leapYear', [1996, 2000, 2004, 2100, 2400]), s('Audit the lantern gaps', ['growing', 20, 2, 2], 3), v('Audit the north star', 'star', 90, 0, true)],
]
