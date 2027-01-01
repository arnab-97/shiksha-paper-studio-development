import { deckFor, resolvePattern, riddleGuess } from './rules.ts'
import type { Action, Level, Stats } from './types.ts'

export const maxActions = 450
export type Board = ReturnType<typeof deckFor>
export type RoundState = { index: number; guesses: number; misses: number; hints: number; shownHints: number; moves: number; combo: number; picked: number[]; matched: string[]; board: Board; shifts: number; waveMisses: number; waveMoves: number; memoryTier: 1 | 2 | 3; status: 'playing' | 'between' | 'complete'; feedback: 'correct' | 'close' | 'retry' | 'shift' | 'hint' | null }

export function newRound(level: Level, seed: number, previous?: RoundState): RoundState {
  const index = previous ? previous.index + 1 : 0
  return { index, guesses: previous?.guesses ?? 0, misses: previous?.misses ?? 0, hints: previous?.hints ?? 0, shownHints: 0, moves: previous?.moves ?? 0, combo: previous?.combo ?? 0, picked: [], matched: [], board: level.game === 'memory' ? deckFor(level.rounds[index], seed + index * 97) : [], shifts: 0, waveMisses: 0, waveMoves: 0, memoryTier: previous?.memoryTier ?? 3, status: 'playing', feedback: null }
}

const finish = (level: Level, state: RoundState): RoundState => ({ ...state, status: state.index + 1 === level.rounds.length ? 'complete' : 'between', combo: state.combo + 1, feedback: 'correct' })

export function applyAction(level: Level, seed: number, state: RoundState, action: Action): RoundState | null {
  if (state.status === 'complete') return null
  if (state.status === 'between') state = newRound(level, seed, state)
  const index = state.index
  if (level.game !== 'memory') {
    if (action.kind === 'hint' && state.shownHints < 3) return { ...state, hints: state.hints + 1, shownHints: state.shownHints + 1, feedback: 'hint' }
    if (action.kind !== 'guess' || action.value.length > 80 || !action.value.trim()) return null
    const feedback = level.game === 'riddle' ? riddleGuess(level.rounds[index], action.value) : resolvePattern(level.rounds[index], seed + index).answer.toLowerCase() === action.value.trim().toLowerCase().replace(/^−/, '-') ? 'correct' : 'retry'
    const next: RoundState = { ...state, guesses: state.guesses + 1, feedback }
    return feedback === 'correct' ? finish(level, next) : { ...next, misses: state.misses + 1, combo: 0 }
  }
  if (action.kind !== 'flip' || !Number.isInteger(action.index)) return null
  const wave = level.rounds[index]
  const picked = state.picked.length >= wave.size ? [] : state.picked
  const card = state.board[action.index]
  if (!card || picked.includes(action.index) || state.matched.includes(card.id)) return null
  const next = { ...state, picked: [...picked, action.index], feedback: null } satisfies RoundState
  if (next.picked.length < wave.size) return next
  next.moves++
  next.waveMoves++
  next.guesses++
  if (next.picked.every(position => state.board[position].group === card.group)) {
    next.matched = [...state.matched, ...next.picked.map(position => state.board[position].id)]
    next.picked = []
    if (next.matched.length === next.board.length) {
      next.memoryTier = Math.min(next.memoryTier, next.waveMoves <= wave.three ? 3 : next.waveMoves <= wave.two ? 2 : 1) as 1 | 2 | 3
      return finish(level, next)
    }
    return { ...next, combo: next.combo + 1, feedback: 'correct' }
  }
  next.misses++
  next.waveMisses++
  next.combo = 0
  return { ...next, feedback: wave.shift && next.waveMisses % 3 === 0 ? 'shift' : 'retry' }
}

export function settleMemory(state: RoundState): RoundState {
  if (state.feedback !== 'shift') return state
  const free = state.board.filter(card => !state.matched.includes(card.id))
  if (free.length < 2) return { ...state, picked: [], feedback: 'retry' }
  let i = 0
  return { ...state, board: state.board.map(card => state.matched.includes(card.id) ? card : free[(++i) % free.length]), picked: [], shifts: state.shifts + 1, feedback: null }
}

export function resultFor(level: Level, state: RoundState, timeMs: number): Stats {
  const accuracy = Math.round((state.guesses - state.misses) * 100 / Math.max(1, state.guesses))
  const cap = Math.max(1, 3 - state.hints)
  const target = level.game === 'pattern' && level.speedSeconds ? level.speedSeconds * 1000 : Infinity
  const stars = level.game === 'memory' ? state.memoryTier : Math.min(cap, state.misses === 0 && timeMs <= target ? 3 : state.misses <= level.rounds.length ? 2 : 1) as 1 | 2 | 3
  return { stars, score: accuracy, accuracy, timeMs: Math.max(0, Math.round(timeMs)), moves: state.moves, hints: state.hints }
}

export function replay(level: Level, seed: number, actions: Action[], timeMs: number) {
  if (actions.length < 1 || actions.length > maxActions) return null
  let state = newRound(level, seed)
  for (const action of actions) {
    const next = applyAction(level, seed, settleMemory(state), action)
    if (!next) return null
    state = next
  }
  return state.status === 'complete' ? resultFor(level, state, timeMs) : null
}
