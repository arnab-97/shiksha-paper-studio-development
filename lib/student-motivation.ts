export type LineKind = 'joke' | 'encouragement' | 'exam'

const LINES: Record<LineKind, readonly string[]> = {
  joke: [
    'Why did the pencil get invited to every party? It had great lead.',
    'What do you call a sleeping dinosaur? A dino-snore.',
    'Why was the maths book so stressed? It had too many problems.',
    'What did the eraser say to the pencil? Don’t worry, I’ll help you fix your mistakes.',
    'Why did the computer bring a snack to the exam? It needed a byte.',
    'Why do crayons never get lost? They always know how to stay inside the lines.',
    'Why did the bunny ace its quiz? It hopped straight to the right answers.',
    'What did the big pencil say to the small one? You are sharp for your age.',
    'Why did the robot stay calm in the test? It had excellent circuitry.',
    'Why did the fox astronaut bring a pencil to space? In case it needed to draw a better planet.',
    'Why don’t bears wear shoes? They already have bear feet.',
    'What do you call a bear with no teeth? A gummy bear.',
  ],
  encouragement: [
    'Every mark tells a story. Read the feedback, then take one small step forward.',
    'Feedback is a map, not a verdict. Use it to plan your next sketch.',
    'Progress comes one question at a time, and you have already shown up. That counts.',
    'A mistake you understand today becomes a point you win tomorrow.',
    'Be proud of the questions you got right, and curious about the ones you did not.',
  ],
  exam: [
    'Take one slow breath. You prepared for this, and you can show what you know.',
    'Read each question twice. A calm start beats a rushed one.',
    'Answer the questions you know first. That builds momentum for the rest.',
    'Stuck on a question? Mark it, move on, and come back with a fresh mind.',
    'You do not need to be perfect. Be curious, be careful, and keep going.',
    'Think of each answer as a sketch. Start simple, then add detail.',
  ],
}

const dayFormatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' })

function hashText(text: string) {
  let hash = 0
  for (const char of text) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return hash
}

/** Picks one line per school day (India time). Deterministic, so server and client render the same text. */
export function pickLine(kind: LineKind, date: Date = new Date(), offset = 0) {
  const lines = LINES[kind]
  return lines[(hashText(dayFormatter.format(date)) + offset) % lines.length]
}
