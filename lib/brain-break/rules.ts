import type { MemoryWave, OddRule, Pattern, Riddle, SeriesRule } from './types.ts'

export function seeded(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
}

export function shuffle<T>(items: readonly T[], seed: number) {
  const result = [...items], next = seeded(seed)
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

export function normalize(text: string) {
  return text.normalize('NFKC').toLowerCase().trim().replace(/^(a|an|the)\s+/, '').replace(/[\s‐–—-]+/g, ' ').replace(/[.!?]+$/, '')
}

function plural(word: string) {
  if (!/^[a-z]+$/.test(word)) return word
  if (/[^aeiou]y$/.test(word)) return `${word.slice(0, -1)}ies`
  return /(?:s|x|z|ch|sh)$/.test(word) ? `${word}es` : `${word}s`
}

function near(a: string, b: string) {
  if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (a[i] === b[i] && i < a.length) i++
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : b.slice(i + 1) === a.slice(i)
}

export function riddleGuess(riddle: Riddle, value: string) {
  const answer = normalize(value)
  const candidates = riddle.answers.map(normalize)
  if (candidates.some(candidate => {
    const words = candidate.split(' ')
    const last = words.pop() ?? ''
    return answer === candidate || answer === [...words, plural(last)].join(' ')
  })) return 'correct'
  return candidates.some(candidate => near(answer, candidate)) ? 'close' : 'retry'
}

const mod = (value: number, modulus: number) => ((value % modulus) + modulus) % modulus
const digitSum = (value: number) => [...String(value)].reduce((sum, digit) => sum + Number(digit), 0)

export function series(rule: SeriesRule, size: number): { terms: string[]; explanation: string } {
  const [kind, a, b, c = 0] = rule
  const terms: number[] = []
  let explanation = ''
  for (let i = 0; i < size; i++) {
    switch (kind) {
      case 'step': terms.push(a + i * b); explanation = `Start at ${a} and ${b < 0 ? 'subtract' : 'add'} ${Math.abs(b)} each step.`; break
      case 'multiply': terms.push(a * b ** i); explanation = `Start at ${a} and multiply by ${b} each time.`; break
      case 'squares': terms.push((a + i * b) ** 2); explanation = `Square the counting numbers starting at ${a}, stepping by ${b}.`; break
      case 'cubes': terms.push((a + i * b) ** 3); explanation = `Cube the counting numbers starting at ${a}, stepping by ${b}.`; break
      case 'triangle': { const n = a + i * b; terms.push(n * (n + 1) / 2); explanation = `Use triangular numbers: add 1 through n, starting with n = ${a} and increasing n by ${b}.`; break }
      case 'powers': terms.push(a ** (b + i)); explanation = `Raise ${a} to consecutive powers, starting at ${b}.`; break
      case 'alternate': terms.push(a + Math.floor(i / 2) * (b + c) + (i % 2) * b); explanation = `Alternate adding ${b} and adding ${c}, starting with ${b}. A negative addend means subtract.`; break
      case 'interleave': terms.push(i % 2 ? b - Math.floor(i / 2) * c : a + Math.floor(i / 2) * c); explanation = `Read two tracks: odd positions start at ${a} and rise by ${c}; even positions start at ${b} and fall by ${c}.`; break
      case 'signs': terms.push((a + i * b) * (i % 2 ? -c : c)); explanation = `The magnitude grows by ${b} each step, but the sign alternates.`; break
      case 'growing': terms.push(a + b * i + c * i * (i - 1) / 2); explanation = `The first change is ${b}; each following change is ${Math.abs(c)} ${c < 0 ? 'less' : 'more'} than the last.`; break
      case 'addPrevious': terms.push(i < 2 ? (i === 0 ? a : b) : terms[i - 2] + terms[i - 1]); explanation = `After ${a} and ${b}, each term is the sum of the previous two.`; break
      case 'digitSum': terms.push(i === 0 ? a : terms[i - 1] + digitSum(terms[i - 1]) + b); explanation = `Add the previous term’s digits together, then add that sum${b ? ` plus ${b}` : ''} to the previous term.`; break
      case 'digits': terms.push(Number(`${a + i * c}${b - i * c}`)); explanation = `The tens digit rises by ${c} while the units digit falls by ${c}.`; break
      case 'clock': terms.push(mod(a - 1 + b * i, c) + 1); explanation = `Advance ${b} on a ${c}-position clock, wrapping after ${c}.`; break
      case 'letters': terms.push(mod(a - 1 + b * i, 26)); explanation = `Advance ${b} positions in the alphabet each step, wrapping from Z to A.`; break
    }
  }
  return { terms: kind === 'letters' ? terms.map(value => String.fromCharCode(65 + value)) : terms.map(String), explanation }
}

const oddLabels: Record<OddRule, string> = {
  prime: 'prime numbers', square: 'perfect squares', cube: 'perfect cubes', multiple3: 'multiples of three', palindrome: 'numbers that read the same backwards', leapYear: 'Gregorian leap years',
}

export function fitsOdd(rule: OddRule, n: number) {
  switch (rule) {
    case 'prime': return n >= 2 && Array.from({ length: Math.max(0, Math.floor(Math.sqrt(n)) - 1) }, (_, i) => i + 2).every(i => n % i !== 0)
    case 'square': return Number.isInteger(Math.sqrt(n))
    case 'cube': return Number.isInteger(Math.cbrt(n))
    case 'multiple3': return n % 3 === 0
    case 'palindrome': return String(n) === [...String(n)].reverse().join('')
    case 'leapYear': return n % 4 === 0 && (n % 100 !== 0 || n % 400 === 0)
  }
}

export function resolvePattern(pattern: Pattern, seed: number) {
  if (pattern.kind === 'odd') {
    const values = pattern.values.map(String)
    const answer = String(pattern.values.find(n => !fitsOdd(pattern.rule, n)))
    return { tiles: values, blank: -1, answer, options: values, instruction: `Which one is not in the group of ${oddLabels[pattern.rule]}?`, explanation: `${answer} does not fit. The other values are ${oddLabels[pattern.rule]}.` }
  }
  if (pattern.kind === 'visual') {
    const length = pattern.matrix ? 9 : 5
    const tiles = Array.from({ length }, (_, i) => String(mod(pattern.start + (pattern.matrix ? (i % 3 + Math.floor(i / 3)) : i) * pattern.turn, 360)))
    const blank = length - 1
    return { tiles, blank, answer: tiles[blank], options: shuffle([0, 90, 180, 270].map(String), seed), instruction: pattern.matrix ? 'Each move right or down turns the symbol by the same quarter-turn. Which tile completes the grid?' : 'The symbol turns the same number of quarter-turns each time. Which orientation comes next?', explanation: `Turn ${Math.abs(pattern.turn)}° ${pattern.turn < 0 ? 'anticlockwise' : 'clockwise'} each step${pattern.matrix ? ', across each row and down each column' : ''}.` }
  }
  const size = pattern.size ?? 6
  const { terms, explanation } = series(pattern.rule, size)
  const blank = pattern.blank ?? size - 1
  const answer = terms[blank]
  const n = Number(answer)
  const choices = Number.isFinite(n) ? [answer, ...[-1, 2, 4].map(offset => String(n + offset))] : [answer, ...[1, 2, 4].map(offset => String.fromCharCode(65 + mod(answer.charCodeAt(0) - 65 + offset, 26)))]
  const families = { step: 'a constant difference', multiply: 'a constant multiplier', squares: 'squares of evenly spaced numbers', cubes: 'cubes of evenly spaced numbers', triangle: 'triangular numbers', powers: 'successive powers of the same number', alternate: 'two repeating changes', interleave: 'two interleaved arithmetic sequences', growing: 'changes that grow or shrink evenly', addPrevious: 'the sum of the last two terms', clock: `a ${pattern.rule[3]}-position clock`, mixed: 'two repeating changes', signs: 'alternating signs with evenly changing magnitudes', digits: 'opposite changes in the two digits', digitSum: 'the sum of the digits of the previous term', letters: 'a fixed alphabet shift' }
  return { tiles: terms, blank, answer, options: pattern.typed ? [] : shuffle(choices, seed), instruction: `${blank === size - 1 ? 'Find the next term' : 'Fill the missing term'}. Look for ${families[pattern.rule[0]]}.`, explanation }
}

export function deckFor(wave: MemoryWave, seed: number) {
  return shuffle(wave.groups.flatMap((group, index) => group.map((label, face) => ({ id: `${index}:${face}`, group: index, label, motif: index % 10 }))), seed)
}
