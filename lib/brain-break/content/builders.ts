import { levelId, type LevelBase, type Game, type MemoryWave, type Riddle, type Pattern, type SeriesRule, type OddRule } from '../types.ts'

export function base<G extends Game>(game: G, chapter: number, index: number, title: string): LevelBase<G> {
  return { game, chapter, id: levelId(game, chapter, index), number: chapter === 6 ? index : (chapter - 1) * 10 + index, title, pack: chapter === 6 ? 'ny2027' : 'core', boss: index === 10 }
}

export function r(title: string, prompt: string, answerKey: string, clue: string, category: string, explanation: string, fact: string): Riddle {
  const answers = answerKey.split('|')
  return { title, prompt, answers, hints: [clue, category, `Starts with ${answers[0][0].toUpperCase()}.`], explanation, fact }
}

export const s = (title: string, rule: SeriesRule, blank?: number, typed?: boolean): Pattern => ({ title, kind: 'series', rule, blank, typed })
export const o = (title: string, rule: OddRule, values: readonly number[]): Pattern => ({ title, kind: 'odd', rule, values })
export const v = (title: string, shape: 'arrow' | 'diamond' | 'star' | 'moon', turn: number, start: number, matrix = false): Pattern => ({ title, kind: 'visual', shape, turn, start, matrix })

export function wave(title: string, columns: number, rows: number, peekMs: number, groups: string, note: string, flags: { triplets?: boolean; motifs?: boolean; shift?: boolean; fade?: boolean; stretch?: boolean } = {}): MemoryWave {
  const sets = groups.split(';').map(group => group.split('|').map(face => face.trim()))
  const size = flags.triplets ? 3 : 2
  const count = columns * rows / size
  return { title, columns, rows, peekMs, size, groups: sets.map(group => group.length === 1 ? [group[0], group[0]] : group), note, three: count + (flags.stretch ? 2 : Math.ceil(count / 2)), two: count + (flags.stretch ? Math.ceil(count / 2) + 2 : count), shift: flags.shift, fade: flags.fade, motifs: flags.motifs }
}
