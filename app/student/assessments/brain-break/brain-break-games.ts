export type ChoiceRound = {
  prompt: string
  choices: string[]
  answer: string
  explanation: string
  hint?: string
}

export const riddles = [
  { id: 'map', prompt: 'I have cities but no houses, rivers but no water, and roads but no cars. What am I?', choices: ['A globe', 'A map', 'A notebook', 'A window'], answer: 'A map', hint: 'You can fold me up when you finish finding your way.', explanation: 'A map draws those places and features without containing the real things.' },
  { id: 'echo', prompt: 'I repeat what you say, but I have no mouth. What am I?', choices: ['A bell', 'A shadow', 'An echo', 'A whistle'], answer: 'An echo', hint: 'Try calling out near a big rock wall.', explanation: 'An echo forms when a sound bounces off a surface and comes back to you.' },
  { id: 'footprints', prompt: 'The more steps you take on wet sand, the more of me you leave behind. What am I?', choices: ['Footprints', 'Pebbles', 'Shells', 'Puddles'], answer: 'Footprints', hint: 'Look down at the trail your feet made.', explanation: 'Each step leaves a new mark where your foot pressed into the sand.' },
  { id: 'comb', prompt: 'I have rows of teeth but cannot bite. You might keep me next to a mirror. What am I?', choices: ['A fork', 'A zip', 'A brush', 'A comb'], answer: 'A comb', hint: 'My teeth help untangle your hair.', explanation: 'The thin, evenly spaced parts of a comb are called teeth.' },
  { id: 'towel', prompt: 'I get wetter the more I help you dry off. What am I?', choices: ['A mirror', 'A towel', 'A soap bar', 'An umbrella'], answer: 'A towel', hint: 'You might wrap yourself in me after a swim.', explanation: 'A towel absorbs water from your skin or hair, so it gets wet as you dry.' },
  { id: 'pencil', prompt: 'I leave a grey trail as I travel across paper, and I get shorter each time you sharpen me. What am I?', choices: ['A ruler', 'An eraser', 'A pencil', 'A paintbrush'], answer: 'A pencil', hint: 'You can erase the trail I leave.', explanation: 'A pencil leaves graphite marks. Sharpening removes a little of its wood and graphite each time.' },
  { id: 'shadow', prompt: 'Without a sound, I follow you in the sunshine and disappear when there is no light. What am I?', choices: ['A cloud', 'A breeze', 'A reflection', 'A shadow'], answer: 'A shadow', hint: 'I form where your body blocks the light.', explanation: 'Your body blocks some of the light, leaving a dark shape on the surface behind you.' },
  { id: 'calendar', prompt: 'I can tell you which day of the week your birthday falls on, but I cannot tell you the time. What am I?', choices: ['A compass', 'A calendar', 'A stopwatch', 'A calculator'], answer: 'A calendar', hint: 'My pages usually show a month at a time.', explanation: 'A calendar lines up dates with weekdays, letting you find out which weekday a birthday falls on.' },
] satisfies (ChoiceRound & { id: string })[]

type Random = () => number

function randomInt(min: number, max: number, random: Random) {
  return min + Math.floor(random() * (max - min + 1))
}

function shuffle<T>(items: readonly T[], random: Random): T[] {
  const shuffled = [...items]
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = randomInt(0, i, random)
    ;[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
  }
  return shuffled
}

export function pickRiddle(previousId?: string, random: Random = Math.random) {
  const available = riddles.filter(riddle => riddle.id !== previousId)
  const riddle = available[randomInt(0, available.length - 1, random)]
  return { ...riddle, choices: shuffle(riddle.choices, random) }
}

const rules = ['add', 'subtract', 'alternate'] as const
export type PatternRule = typeof rules[number]

export function createPattern(previousRule?: PatternRule, random: Random = Math.random) {
  const possible = rules.filter(rule => rule !== previousRule)
  const rule = possible[randomInt(0, possible.length - 1, random)]
  const step = randomInt(2, 8, random)
  const other = (step - 2 + randomInt(1, 6, random)) % 7 + 2
  const steps = rule === 'alternate' ? [step, other] : [rule === 'subtract' ? -step : step]
  const terms = [randomInt(2, 18, random) + (rule === 'subtract' ? 4 * step + 4 : 0)]
  for (let i = 0; i < 4; i++) terms.push(terms[i] + steps[i % steps.length])
  const answer = terms[4]
  const distractors = [answer - 2, answer + 1, answer + 3]
  const explanation = rule === 'alternate' ? `The steps alternate: add ${step}, then add ${other}, and repeat.` : `${rule === 'add' ? 'Add' : 'Subtract'} ${step} each time.`
  return { rule, terms: terms.slice(0, 4), prompt: 'Which number comes next?', choices: shuffle([answer, ...distractors], random).map(String), answer: String(answer), explanation }
}

export const memorySymbols = ['Star', 'Moon', 'Leaf', 'Sun', 'Heart', 'Diamond'] as const
export type MemorySymbol = typeof memorySymbols[number]

export function createMemoryDeck(random: Random = Math.random): MemorySymbol[] {
  return shuffle([...memorySymbols, ...memorySymbols], random)
}

export type MemoryState = {
  deck: MemorySymbol[]
  open: number[]
  matched: number[]
  moves: number
  feedback: string
}

type MemoryAction = { type: 'flip'; index: number } | { type: 'conceal' }

export function startMemory(deck: MemorySymbol[]): MemoryState {
  return { deck, open: [], matched: [], moves: 0, feedback: '' }
}

export function memoryReducer(state: MemoryState, action: MemoryAction): MemoryState {
  const { deck, open, matched, moves } = state
  if (action.type === 'conceal') return open.length === 2 ? { ...state, open: [] } : state
  const { index } = action
  if (!Number.isInteger(index) || index < 0 || index >= deck.length || open.length === 2 || open.includes(index) || matched.includes(index)) return state
  if (!open.length) return { ...state, open: [index], feedback: `${deck[index]} revealed. Choose another tile.` }
  const first = open[0]
  if (deck[first] !== deck[index]) return { ...state, open: [first, index], moves: moves + 1, feedback: `${deck[first]} and ${deck[index]} do not match. Try another pair.` }
  const nextMatched = [...matched, first, index]
  return { ...state, open: [], matched: nextMatched, moves: moves + 1, feedback: nextMatched.length === deck.length ? `You found all six pairs in ${moves + 1} moves!` : `You matched the ${deck[index].toLowerCase()} pair.` }
}
