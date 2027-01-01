import type { Match } from './types'

export const questions = [
  { prompt: 'Which part of a plant mainly makes its food?', options: ['Roots', 'Leaves', 'Flowers', 'Stem'], answer: 1 },
  { prompt: 'Which term describes water changing into vapour?', options: ['Condensation', 'Freezing', 'Evaporation', 'Melting'], answer: 2 },
  { prompt: 'Which word is an adverb in “She ran quickly”?', options: ['She', 'ran', 'quickly', 'None'], answer: 2 },
  { prompt: 'Which of these is a physical change?', options: ['Burning paper', 'Rusting iron', 'Cooking an egg', 'Melting ice'], answer: 3 },
  { prompt: 'Which word is closest in meaning to “curious”?', options: ['Inquisitive', 'Careless', 'Silent', 'Tired'], answer: 0 },
] as const
const lines = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]]
export function startMatch(match: Match, guest: string, now: number): Match {
  return { ...match, guest, status: 'active', board: Array(9).fill(0), turns: 0, winner: null, scores: [0, 0], progress: [0, 0], deadline: now + 60_000 }
}
export function finishQuiz(match: Match): Match {
  const [a, b] = match.scores
  return { ...match, status: 'done', winner: a === b ? 0 : a > b ? 1 : 2 }
}
export function playMatch(match: Match, actor: string, value: number, now: number): Match {
  const side = actor === match.host ? 0 : actor === match.guest ? 1 : -1
  if ((side !== 0 && side !== 1) || match.status !== 'active' || !Number.isInteger(value)) return match
  if (match.kind === 'quiz') {
    if (now >= match.deadline) return finishQuiz(match)
    const question = questions[match.progress[side]]
    if (!question || value < 0 || value > 3) return match
    const scores: Match['scores'] = [...match.scores], progress: Match['progress'] = [...match.progress]
    scores[side] += Number(question.answer === value); progress[side]++
    const next = { ...match, scores, progress }
    return progress.every(count => count >= questions.length) ? finishQuiz(next) : next
  }
  if (match.turns % 2 !== side || value < 0 || value >= 9 || match.board[value]) return match
  const board = [...match.board]; board[value] = side + 1
  const turns = match.turns + 1
  const winner = lines.some(line => line.every(cell => board[cell] === side + 1)) ? side + 1 : turns === 9 ? 0 : null
  return { ...match, board, turns, winner, status: winner === null ? 'active' : 'done' }
}
export function botMove(board: number[]) {
  for (const side of [2, 1]) for (const line of lines) if (line.filter(i => board[i] === side).length === 2) { const empty = line.find(i => !board[i]); if (empty !== undefined) return empty }
  return [4, 0, 8, 2, 6, 1, 3, 5, 7].find(i => !board[i]) ?? -1
}
