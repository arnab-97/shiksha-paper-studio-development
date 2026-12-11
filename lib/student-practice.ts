export const PRACTICE_SET_LIMIT = 3

export const PRACTICE_SET_FIELDS = 'id,questions,answers,score,total,completed_at' as const

type PracticeRow = { id: string; questions: unknown; answers: unknown; score: number | null; total: number; completed_at: string | null }

export function practiceSetForStudent(row: PracticeRow) {
  const questions = Array.isArray(row.questions) ? row.questions as Array<Record<string, unknown>> : []
  const completed = Boolean(row.completed_at)
  const answers = completed && Array.isArray(row.answers) ? row.answers as Array<Record<string, unknown>> : []
  return {
    id: row.id,
    questions: questions.map(question => ({
      id: String(question.id ?? ''),
      topic: String(question.topic ?? 'Practice'),
      prompt: String(question.prompt ?? ''),
      options: Array.isArray(question.options) ? question.options.filter((option): option is string => typeof option === 'string') : [],
    })),
    answers: answers.flatMap(answer => typeof answer.questionId === 'string' && typeof answer.answer === 'string' && typeof answer.isCorrect === 'boolean'
      ? [{ questionId: answer.questionId, answer: answer.answer, isCorrect: answer.isCorrect }]
      : []),
    score: completed ? row.score : null,
    total: row.total,
    completedAt: row.completed_at,
    ...(completed ? { solutions: questions.map(question => ({ id: String(question.id ?? ''), correctAnswer: String(question.correctAnswer ?? ''), explanation: String(question.explanation ?? '') })) } : {}),
  }
}

export type StudentPracticeSet = ReturnType<typeof practiceSetForStudent>
