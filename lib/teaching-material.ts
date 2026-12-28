export const teachingMaterialTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'] as const
export const teachingMaterialAccept = teachingMaterialTypes.join(',')
export const teachingMaterialBytes = 4_000_000
export const teachingMaterialCount = 5
export const teachingMaterialTextLimit = 8_000
export const syllabusNotesLimit = 12_000
export const teachingModel = 'google/gemini-3.5-flash-lite'

export const sprintDifficulties = {
  easy: 'Test recall or a single direct step.',
  moderate: 'Ask students to apply one familiar idea in context.',
  hard: 'Require several steps or a careful comparison within the topic.',
  complex: 'Combine multiple ideas or ask students to interpret a realistic scenario.',
  tricky: 'Use plausible distractors based on common misconceptions and require careful reasoning. Do not use misleading wording or ambiguous answers.',
} as const

export type SprintDifficulty = keyof typeof sprintDifficulties
