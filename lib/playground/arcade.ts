import { z } from 'zod'
import { questions } from './games.ts'
import { maskMessage } from './types.ts'
export const capacity = [2, 2, 4, 6, 2, 2, 6]
export const sentences = [
  'The moon reflects light from the sun.',
  'Water freezes at zero degrees Celsius.',
  'Plants use sunlight to make food.',
  'A triangle has three sides and three angles.',
]
export const words = [
  ['orbit', 'The path of one body around another.'],
  ['prism', 'A solid that can split light into colours.'],
  ['energy', 'The ability to do work.'],
  ['oxygen', 'A gas we use to breathe.'],
  ['fraction', 'A part of a whole.'],
  ['habitat', 'The natural home of an organism.'],
  ['radius', 'The distance from a circle’s centre to its edge.'],
]
export const sketches = [
  ['house', [60, 100, 180, 20, 300, 100, 300, 190, 60, 190, 60, 100, 300, 100], [150, 190, 150, 135, 210, 135, 210, 190]],
  [
    'tree',
    [150, 190, 165, 105, 190, 105, 205, 190, 150, 190],
    [165, 105, 90, 110, 122, 66, 108, 66, 180, 10, 252, 66, 238, 66, 270, 110, 190, 105],
  ],
  [
    'kite',
    [180, 15, 240, 70, 180, 155, 120, 70, 180, 15, 180, 155],
    [120, 70, 240, 70],
    [180, 155, 160, 175, 194, 186, 166, 204],
  ],
  [
    'boat',
    [55, 140, 300, 140, 255, 186, 95, 186, 55, 140],
    [165, 140, 165, 18, 260, 122, 165, 122],
    [152, 40, 98, 122, 152, 122, 152, 40],
  ],
] as const
export function math(n: number) {
  const k = (n % 13) + 2
  return [
    [`25% of ${k * 12}`, k * 3],
    [`3/4 of ${k * 8}`, k * 6],
    [`2 : 5 = ${k * 2} : ?`, k * 5],
    [`${k} × 7 − 4`, k * 7 - 4],
  ][n % 4]
}
const ints = z.array(z.number().int().min(-1).max(10000000)).max(128)
export const stroke = z.array(z.number().int().min(0).max(360)).min(6).max(256)
export const matchSchema = z.object({
  code: z.string().max(8),
  game: z.number().int().min(0).max(6),
  ids: z.array(z.string().max(64)).min(1).max(6),
  phase: z.enum(['waiting', 'playing', 'finished']),
  rev: z.number().int(),
  epoch: z.number().int(),
  seed: z.number().int().min(0).max(999),
  score: ints,
  steps: ints,
  chain: ints,
  board: ints,
  shown: ints,
  won: ints,
  turn: z.number().int().min(0).max(5),
  round: z.number().int().min(0).max(6),
  seconds: z.number(),
  elapsed: z.number(),
  pause: z.number(),
  rope: z.number(),
  lines: z.array(stroke).max(80),
  chat: z.array(z.string().max(120)).max(6),
  finish: ints,
  answer: z.string().max(48),
})
export type Game = z.infer<typeof matchSchema>
export type Input = string | number | number[]
export function createGame(game: number, ids: string[], code: string, big = false, epoch = 0): Game {
  const board = game === 4 ? Array.from({ length: big ? 20 : 16 }, (_, i) => i >> 1) : Array(42).fill(0)
  if (game === 4)
    for (let i = board.length - 1; i; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[board[i], board[j]] = [board[j], board[i]]
    }
  return {
    game,
    ids,
    code,
    phase: ids.length > 1 ? 'playing' : 'waiting',
    epoch,
    rev: 0,
    seed: Math.floor(Math.random() * 1000),
    score: ids.map(() => 0),
    steps: ids.map(() => 0),
    chain: ids.map(() => 0),
    board,
    shown: [],
    won: [],
    turn: 0,
    round: 0,
    seconds: [60, 180, 90, 60, 180, 20, 45][game],
    elapsed: 0,
    pause: 0,
    rope: 0,
    lines: [],
    chat: [],
    finish: [],
    answer: '',
  }
}
export const sentence = (g: Game) => sentences[g.seed % sentences.length]
export const word = (g: Game) => words[(g.seed + g.round) % words.length]
export const drawing = (g: Game) => sketches[(g.seed + g.round) % sketches.length]
export function winners(g: Game) {
  return g.ids.flatMap((_, i) =>
    (
      g.game === 3
        ? g.rope !== 0 && (i % 2 === 0) === g.rope > 0
        : g.game === 2 && g.finish.length
          ? g.finish[0] === i
          : g.score[i] === Math.max(...g.score) && g.score.some((n) => n !== g.score[i])
    )
      ? [i]
      : []
  )
}
function reveal(g: Game) {
  g.pause = 2.6
  g.answer = g.game === 5 ? word(g)[0] : drawing(g)[0]
}
export function play(g: Game, i: number, v: Input) {
  if (g.phase !== 'playing' || g.pause > 0 || !g.ids[i]) return
  const n = g.steps[i]
  switch (g.game) {
    case 0:
      if (typeof v === 'number' && questions[n]) {
        if (v === questions[n].answer) g.score[i]++
        g.steps[i]++
        if (g.steps.every((k) => k === questions.length)) g.phase = 'finished'
      }
      break
    case 1: {
      if (i !== g.turn || typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > 6) return
      let j = 35 + v
      while (j >= 0 && g.board[j]) j -= 7
      if (j < 0) return
      g.board[j] = i + 1
      g.turn = 1 - i
      for (const [dx, dy] of [
        [1, 0],
        [0, 1],
        [1, 1],
        [1, -1],
      ]) {
        let count = 1
        for (const s of [-1, 1])
          for (let t = 1; t <= 3; t++) {
            const x = v + dx * t * s,
              y = Math.floor(j / 7) + dy * t * s
            if (x < 0 || x > 6 || g.board[y * 7 + x] !== i + 1) break
            count++
          }
        if (count >= 4) {
          g.score[i] = 1
          g.phase = 'finished'
        }
      }
      if (g.board.every(Boolean)) g.phase = 'finished'
      break
    }
    case 2:
      if (typeof v === 'string' && sentence(g).startsWith(v) && v.length > n) {
        g.score[i] = g.steps[i] = v.length
        if (v === sentence(g)) {
          g.finish.push(i)
          if (g.finish.length === g.ids.length) g.phase = 'finished'
          else g.seconds = Math.min(g.seconds, 12)
        }
      }
      break
    case 3:
      if (typeof v === 'string' && v.trim()) {
        if (+v === math(g.seed + n)[1]) {
          const pull = ++g.chain[i] >= 3 ? 2 : 1
          g.rope += (i % 2 ? -1 : 1) * pull
          g.score[i] += pull
          if (Math.abs(g.rope) >= 10) g.phase = 'finished'
        } else g.chain[i] = 0
        g.steps[i]++
      }
      break
    case 4:
      if (
        i === g.turn &&
        typeof v === 'number' &&
        Number.isInteger(v) &&
        g.board[v] != null &&
        !g.shown.includes(v) &&
        !g.won.includes(v)
      ) {
        g.shown.push(v)
        if (g.shown.length === 2) {
          if (g.board[g.shown[0]] === g.board[v]) {
            g.won.push(...g.shown)
            g.shown = []
            g.score[i]++
            if (g.won.length === g.board.length) g.phase = 'finished'
          } else g.pause = 0.9
        }
      }
      break
    case 5:
      if (typeof v === 'string' && v.trim().toLowerCase() === word(g)[0]) {
        g.score[i]++
        reveal(g)
      }
      break
    case 6:
      if (i === g.turn) {
        if (v === 'undo') g.lines.pop()
        else if (v === 'clear') g.lines = []
        else if (Array.isArray(v) && g.lines.length < 80 && v.length % 2 === 0 && stroke.safeParse(v).success)
          g.lines.push(v)
      } else if (typeof v === 'string') {
        if (v.trim().toLowerCase() === drawing(g)[0]) {
          g.score[i] += 2
          g.score[g.turn]++
          reveal(g)
        } else g.chat = [...g.chat, `${i + 1}: ${maskMessage(v.slice(0, 60))}`].slice(-6)
      }
      break
  }
}
export function tick(g: Game, dt: number) {
  if (g.phase !== 'playing') return
  g.elapsed += dt
  if (g.pause > 0) {
    g.pause = Math.max(0, g.pause - dt)
    if (!g.pause) {
      if (g.game === 4) {
        g.turn = 1 - g.turn
        g.shown = []
      } else if (g.round + 1 >= (g.game === 5 ? 5 : g.ids.length)) g.phase = 'finished'
      else {
        g.round++
        g.answer = ''
        g.turn = g.game === 6 ? g.round : 0
        g.seconds = g.game === 5 ? 20 : 45
        g.lines = []
        g.chat = []
      }
    }
    return
  }
  g.seconds = Math.max(0, g.seconds - dt)
  if (!g.seconds) {
    if (g.game >= 5) reveal(g)
    else g.phase = 'finished'
  }
}
export function bot(g: Game) {
  const n = g.steps[1],
    pick = (a: number[]) => a[Math.floor(Math.random() * a.length)]
  switch (g.game) {
    case 0:
      return play(g, 1, Math.random() < 0.75 ? (questions[n]?.answer ?? 0) : 0)
    case 1:
      return play(g, 1, pick([0, 1, 2, 3, 4, 5, 6].filter((j) => !g.board[j])))
    case 2:
      return play(g, 1, sentence(g).slice(0, n + 1))
    case 3:
      return play(g, 1, String(math(g.seed + n)[1]))
    case 4: {
      const cells = g.board.map((_, j) => j).filter((j) => !g.shown.includes(j) && !g.won.includes(j))
      return play(
        g,
        1,
        Math.random() < 0.3 && g.shown.length
          ? (cells.find((j) => g.board[j] === g.board[g.shown[0]]) ?? pick(cells))
          : pick(cells)
      )
    }
    case 5:
      if (g.seconds < 9) play(g, 1, word(g)[0])
      break
    case 6:
      if (g.turn === 1) {
        const path = drawing(g)[g.lines.length + 1]
        if (Array.isArray(path)) play(g, 1, [0, 5, ...path])
      } else if (g.lines.length && g.seconds < 32) play(g, 1, drawing(g)[0])
      break
  }
}
