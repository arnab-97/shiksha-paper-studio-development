export const teachingMaterialTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'] as const
export const teachingMaterialAccept = teachingMaterialTypes.join(',')
export const teachingMaterialBytes = 4_000_000
export const teachingMaterialCount = 5
export const teachingMaterialTextLimit = 8_000
export const syllabusNotesLimit = 12_000
export const teachingModel = 'google/gemini-3.5-flash-lite'

export const sprintDifficulties = {
  easy: 'Use direct recall, definitions, and basic identification stated in the provided chapter material.',
  moderate: 'Use a standard application, simple conversion, or one-step reasoning shown by the provided chapter material.',
  hard: 'Use multi-step problem solving or compare concepts taught in the same provided chapter.',
  tricky: 'Test a common misconception, careful reading, or a plausible distractor based only on rules stated in the provided chapter. Keep wording fair and unambiguous.',
  complex: 'Use a scenario or word problem that combines multiple subtopics from the same provided chapter without introducing outside concepts.',
} as const

export type SprintDifficulty = keyof typeof sprintDifficulties
