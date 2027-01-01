import { base, s } from './content/builders.ts'
import { everyday, wordplay } from './content/riddle-warmup.ts'
import { humanities, science } from './content/riddle-scholars.ts'
import { logic, newYear } from './content/riddle-summit.ts'
import * as patterns from './content/patterns.ts'
import * as memoryStart from './content/memory-warmup.ts'
import { scholars, stretchBoards } from './content/memory-scholars.ts'
import * as memoryEnd from './content/memory-summit.ts'
import { seeded, shuffle } from './rules.ts'
import type { Game, Level } from './types.ts'

export const catalog: Record<Game, readonly Level[]> = {
  riddle: [everyday, wordplay, science, humanities, logic, newYear].flatMap((chapter, c) => chapter.map((rounds, i) => ({ ...base('riddle', c + 1, i + 1, rounds[0].title), rounds }))),
  pattern: [patterns.warmUp, patterns.rising, patterns.scholars, patterns.stretch, patterns.summit, patterns.seasonal].flatMap((chapter, c) => chapter.map((rounds, i) => ({ ...base('pattern', c + 1, i + 1, rounds[0].title), rounds, speedSeconds: i === 9 ? Math.max(90, 155 - c * 12) : undefined }))),
  memory: [memoryStart.warmUp, memoryStart.rising, scholars, stretchBoards, memoryEnd.summit, memoryEnd.seasonal].flatMap((chapter, c) => chapter.map((rounds, i) => ({ ...base('memory', c + 1, i + 1, rounds[0].title), rounds }))),
}

export const levelsById = new Map(Object.values(catalog).flat().map(level => [level.id, level]))

export function remix(game: Game, seed: number): Level {
  const random = seeded(seed)
  const common = { id: 'remix', pack: 'remix', chapter: 0, number: 0, boss: false } as const
  if (game === 'riddle') {
    const pool = catalog.riddle.flatMap(level => level.game === 'riddle' && level.pack === 'core' ? level.rounds : [])
    return { ...common, game, title: 'Riddle Remix', rounds: shuffle(pool, seed).slice(0, 3) }
  }
  if (game === 'memory') {
    const pool = catalog.memory.flatMap(level => level.game === 'memory' && level.pack === 'core' && level.chapter < 3 ? level.rounds : [])
    const waves = shuffle(pool, seed).slice(0, 2).map(wave => ({ ...wave, peekMs: Math.max(3000, wave.peekMs - 850) }))
    return { ...common, game, title: 'Memory Remix', rounds: waves }
  }
  const a = Math.floor(random() * 81) - 40, b = Math.floor(random() * 8) + 2, c = Math.floor(random() * 5) + 1
  return { ...common, game, title: 'Endless Sprint', speedSeconds: 125, rounds: [s('Constant checkpoint', ['step', a, b], 3), s('Double track', ['interleave', a, a + 60, c], 2), s('Widening gaps', ['growing', a + 2, b, c]), s('Multiplication relay', ['multiply', c, 2], 3), s('Turning point', ['alternate', a - 4, b, -c], 4)] }
}
