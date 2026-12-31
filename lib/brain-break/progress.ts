import { levelId, type Game, type LevelBase, type Stats, type Tier } from './types.ts'

export type LevelRecord = { bestStars: Tier; bestScore: number; bestTimeMs: number | null; bestMoves: number | null; attempts: number; firstClearedAt: number | null; skipped: boolean }
export type Progress = { version: 1; levels: Record<string, LevelRecord>; streaks: Partial<Record<Game, { count: number; updated: number }>> }
export const emptyProgress: Progress = { version: 1, levels: {}, streaks: {} }
const blank: LevelRecord = { bestStars: 0, bestScore: 0, bestTimeMs: null, bestMoves: null, attempts: 0, firstClearedAt: null, skipped: false }

export function chapterClears(progress: Progress, game: Game, chapter: number) {
  return Array.from({ length: 10 }, (_, i) => levelId(game, chapter, i + 1)).filter(id => progress.levels[id]?.bestStars > 0).length
}

export function chapterOpen(progress: Progress, game: Game, chapter: number, season: boolean) {
  if (chapter === 6) return season
  for (let i = 1; i < chapter; i++) if (chapterClears(progress, game, i) < 7) return false
  return true
}

export function levelStatus(progress: Progress, level: LevelBase<Game>, season: boolean): 'locked' | 'unlocked' | 'completed' {
  if (!chapterOpen(progress, level.game, level.chapter, season)) return 'locked'
  if (progress.levels[level.id]?.bestStars) return 'completed'
  const index = (level.number - 1) % 10
  for (let i = 1; i <= index; i++) {
    const prior = progress.levels[levelId(level.game, level.chapter, i)]
    if (!prior?.bestStars && !prior?.skipped) return 'locked'
  }
  return 'unlocked'
}

export function canSkip(progress: Progress, level: LevelBase<Game>, season: boolean) {
  if (level.number % 10 === 0 || levelStatus(progress, level, season) !== 'unlocked') return false
  const current = progress.levels[level.id]
  if (!current?.attempts || current.skipped) return false
  const skipped = Array.from({ length: 10 }, (_, i) => progress.levels[levelId(level.game, level.chapter, i + 1)]).filter(entry => entry?.skipped && !entry.bestStars).length
  return skipped < 3
}

export function updateProgress(progress: Progress, level: LevelBase<Game>, change: 'attempt' | 'skip' | 'abandon' | Stats, now = Date.now()): Progress {
  if (change === 'abandon') return { ...progress, streaks: { ...progress.streaks, [level.game]: { count: 0, updated: now } } }
  const prior = progress.levels[level.id] ?? blank
  const record = { ...prior }
  if (change === 'attempt') record.attempts = Math.min(100000, prior.attempts + 1)
  else if (change === 'skip') record.skipped = true
  else {
    record.firstClearedAt ??= now
    record.bestStars = Math.max(record.bestStars, change.stars) as Tier
    record.bestScore = Math.max(record.bestScore, change.score)
    record.bestTimeMs = record.bestTimeMs === null ? change.timeMs : Math.min(record.bestTimeMs, change.timeMs)
    record.bestMoves = record.bestMoves === null ? change.moves : Math.min(record.bestMoves, change.moves)
  }
  const streaks = typeof change === 'object' ? { ...progress.streaks, [level.game]: { count: (progress.streaks[level.game]?.count ?? 0) + 1, updated: now } } : progress.streaks
  return { version: 1, levels: { ...progress.levels, [level.id]: record }, streaks }
}

const number = (input: unknown, max: number, min = 0) => typeof input === 'number' && Number.isSafeInteger(input) && input >= min && input <= max ? input : null
const object = (value: unknown): Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {}

export function decodeProgress(text: string | null): Progress {
  if (!text || text.length > 120000) return emptyProgress
  try {
    const parsed = object(JSON.parse(text))
    if (parsed.version !== 1) return emptyProgress
    const levels: Progress['levels'] = {}
    for (const [id, value] of Object.entries(object(parsed.levels))) {
      if (!/^(riddle|pattern|memory)-(?:0[1-9]|[1-4][0-9]|50|ny-(?:0[1-9]|10))$/.test(id)) continue
      const row = object(value)
      levels[id] = { bestStars: (number(row.bestStars, 3) ?? 0) as Tier, bestScore: number(row.bestScore, 100) ?? 0, bestTimeMs: number(row.bestTimeMs, 86400000), bestMoves: number(row.bestMoves, 10000), attempts: number(row.attempts, 100000) ?? 0, firstClearedAt: number(row.firstClearedAt, 8.64e15, 1), skipped: row.skipped === true }
    }
    const streaks: Progress['streaks'] = {}
    for (const game of ['memory', 'pattern', 'riddle'] as const) {
      const row = object(object(parsed.streaks)[game])
      const updated = number(row.updated, 8.64e15)
      if (updated !== null) streaks[game] = { count: number(row.count, 100000) ?? 0, updated }
    }
    return { version: 1, levels, streaks }
  } catch { return emptyProgress }
}

const min = (a: number | null, b: number | null) => a === null ? b : b === null ? a : Math.min(a, b)
export function mergeProgress(a: Progress, b: Progress): Progress {
  const levels = { ...a.levels }
  for (const [id, next] of Object.entries(b.levels)) {
    const prior = levels[id]
    levels[id] = !prior ? next : { bestStars: Math.max(prior.bestStars, next.bestStars) as Tier, bestScore: Math.max(prior.bestScore, next.bestScore), bestTimeMs: min(prior.bestTimeMs, next.bestTimeMs), bestMoves: min(prior.bestMoves, next.bestMoves), attempts: Math.max(prior.attempts, next.attempts), firstClearedAt: min(prior.firstClearedAt, next.firstClearedAt), skipped: prior.skipped || next.skipped }
  }
  const streaks = { ...a.streaks }
  for (const game of ['memory', 'riddle', 'pattern'] as const) if ((b.streaks[game]?.updated ?? 0) > (streaks[game]?.updated ?? 0)) streaks[game] = b.streaks[game]
  return { version: 1, levels, streaks }
}
