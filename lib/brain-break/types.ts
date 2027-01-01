export const games = ['riddle', 'pattern', 'memory'] as const
export type Game = typeof games[number]
export const chapters = ['Warm-Up', 'Rising Spark', 'Scholar’s Path', 'Brain Stretch', 'Grandmaster Summit', 'New Year 2027'] as const
export type Pack = 'core' | 'ny2027' | 'remix'
export type Tier = 0 | 1 | 2 | 3
export type Challenge = 'easy' | 'moderate' | 'hard' | 'tricky'

export function challengeAt(index: number, size: number): Challenge {
  const position = index / size
  return position < 0.1 ? 'easy' : position < 0.3 ? 'moderate' : position < 0.7 ? 'hard' : 'tricky'
}
export type Hints = readonly [string, string, string]
export type Riddle = { title: string; prompt: string; answers: readonly string[]; hints: Hints; explanation: string; fact: string }
export type SeriesRule =
  | ['step' | 'multiply' | 'squares' | 'cubes' | 'triangle' | 'powers' | 'digitSum' | 'letters', number, number]
  | ['alternate' | 'interleave' | 'growing' | 'clock' | 'mixed' | 'signs' | 'digits', number, number, number]
  | ['addPrevious', number, number]
export type OddRule = 'prime' | 'square' | 'cube' | 'multiple3' | 'palindrome' | 'leapYear'
export type Pattern = { title: string } & (
  | { kind: 'series'; rule: SeriesRule; size?: number; blank?: number; typed?: boolean }
  | { kind: 'odd'; rule: OddRule; values: readonly number[] }
  | { kind: 'visual'; shape: 'arrow' | 'diamond' | 'star' | 'moon'; turn: number; start: number; matrix?: boolean }
)
export type MemoryWave = { title: string; columns: number; rows: number; groups: readonly (readonly string[])[]; peekMs: number; size: 2 | 3; three: number; two: number; note: string; shift?: boolean; fade?: boolean; motifs?: boolean }
export type LevelBase<G extends Game> = { game: G; id: string; pack: Pack; chapter: number; number: number; title: string; boss: boolean }
export type Level = (LevelBase<'riddle'> & { rounds: readonly Riddle[] }) | (LevelBase<'pattern'> & { rounds: readonly Pattern[]; speedSeconds?: number }) | (LevelBase<'memory'> & { rounds: readonly MemoryWave[] })
export type Stats = { stars: 1 | 2 | 3; score: number; timeMs: number; moves: number; hints: number; accuracy: number }
export type Action = { kind: 'guess'; value: string } | { kind: 'hint' } | { kind: 'flip'; index: number }
export type Attempt = { id: string; seed: number; startedAt?: number }
export type Receipt = { xp: number; stars: number; kind: 'first' | 'improvement' | 'none' }
export const seasonStart = Date.parse('2026-12-31T18:30:00Z')
export const seasonEnd = Date.parse('2027-01-31T18:30:00Z')
export function newYear2027(now: number) { return now >= seasonStart && now < seasonEnd }
export function levelId(game: Game, chapter: number, index: number) { return `${game}-${chapter === 6 ? 'ny-' : ''}${String(chapter === 6 ? index : (chapter - 1) * 10 + index).padStart(2, '0')}` }
