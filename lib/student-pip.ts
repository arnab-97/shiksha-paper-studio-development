import { z } from 'zod'

export const pipTipsSchema = z.array(z.string().trim().min(20).max(180)).length(4)

export function validPipTips(value: unknown) {
  const parsed = pipTipsSchema.safeParse(value)
  if (!parsed.success || parsed.data.some(tip => /[<>\r\n]|https?:|www\.|@/i.test(tip))) return null
  const normalized = parsed.data.map(tip => tip.toLowerCase().replace(/[^a-z0-9]/g, ''))
  return new Set(normalized).size === parsed.data.length ? parsed.data : null
}

export function getPipSignals(score: number | null, total: number | null, submitted: boolean, completedPractice: number) {
  const ratio = score !== null && total !== null && total > 0 && score >= 0 && score <= total ? score / total : null
  return {
    result: ratio === null ? 'not available' : ratio < 0.55 ? 'review the basics' : ratio < 0.85 ? 'build confidence' : 'ready for a challenge',
    recentSubmission: submitted,
    recentPractice: completedPractice >= 2 ? 'more than one session' : completedPractice === 1 ? 'one session' : 'not recorded',
  } as const
}

export const generalPipTips = [
  'Pick one small task and give it five focused minutes. Starting is the hardest part!',
  'Before you close your notes, try saying one new idea in your own words.',
  'Write down one question you are curious about. It gives you a place to start next time.',
  'Try reading one example, then cover it and see what steps you remember.',
]

export function fallbackPipTips(signals: ReturnType<typeof getPipSignals>) {
  const resultTips = {
    'not available': generalPipTips[0],
    'review the basics': 'In a released result, find one question to revisit. Try a worked example first, then have another go.',
    'build confidence': 'Pick one question from a released result and explain a step you used. Then try a similar question.',
    'ready for a challenge': 'Choose an idea from a released result and make up a slightly trickier version to try.',
  }
  return [
    resultTips[signals.result],
    signals.recentPractice !== 'not recorded' ? 'After practising, jot down one trick that helped. Try using it again tomorrow without your notes.' : generalPipTips[1],
    signals.recentSubmission ? 'After handing in work, note one thing you would do the same next time and one thing you would change.' : generalPipTips[2],
    generalPipTips[3],
  ]
}
