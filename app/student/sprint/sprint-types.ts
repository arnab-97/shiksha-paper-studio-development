export type SprintBreakdownItem = { id: string; index: number; prompt: string; options: string[]; answer: number; explanation: string; chosen: number | null; correct: boolean }
export type SprintResult = { correctCount: number; total: number; score: number; breakdown: SprintBreakdownItem[] }
export type SprintNextPreview = { subject: string; topic: string; date: string }
export type SprintRewardSummary = { xpAwarded: number; starsAwarded: number; levelUp?: boolean; level?: number; newBadges: { id: string; name: string; description: string; icon: string; stars?: number }[] }

export type SprintView = {
  set: { id: string; date: string; subject: string; topic: string; source: string }
  attempt: { id: string; submitted: boolean; startedAt: string; submittedAt: string | null }
  questions: Array<{ id: string; index: number; prompt: string; options: string[] }>
  result: SprintResult | null
  nextPreview: SprintNextPreview | null
}
