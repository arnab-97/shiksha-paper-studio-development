import { z } from 'zod'

export const resultAnalysisSchema = z.object({
  summary: z.string().trim().min(10).max(1200),
  strengths: z.array(z.object({
    title: z.string().trim().min(2).max(100),
    detail: z.string().trim().min(4).max(600),
  })).max(5),
  improvements: z.array(z.object({
    topic: z.string().trim().min(2).max(120),
    issue: z.string().trim().min(4).max(600),
    nextStep: z.string().trim().min(4).max(600),
    relatedQuestionIds: z.array(z.string().uuid()).max(8),
  })).max(6),
  studyPlan: z.array(z.string().trim().min(4).max(300)).max(5),
})

export type ResultAnalysis = z.infer<typeof resultAnalysisSchema>

export const generatedPracticeQuestionSchema = z.object({
  topic: z.string().trim().min(2).max(120),
  prompt: z.string().trim().min(8).max(1200),
  options: z.array(z.string().trim().min(1).max(300)).min(2).max(4),
  correctAnswer: z.string().trim().min(1).max(300),
  explanation: z.string().trim().min(8).max(700),
}).refine(question => question.options.some(option => option === question.correctAnswer), {
  message: 'The correct answer must be one of the provided options.',
})

export const generatedPracticeQuestionsSchema = z.array(generatedPracticeQuestionSchema).min(2).max(5)
export type GeneratedPracticeQuestion = z.infer<typeof generatedPracticeQuestionSchema>
