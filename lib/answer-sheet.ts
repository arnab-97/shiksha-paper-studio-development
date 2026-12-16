export const ANSWER_SHEET_MAX_FILES = 8
export const ANSWER_SHEET_MAX_FILE_BYTES = 4 * 1024 * 1024
export const ANSWER_SHEET_MAX_TOTAL_BYTES = 20 * 1024 * 1024
export const ANSWER_SHEET_TYPES = ['application/pdf', 'image/jpeg', 'image/png'] as const

type MimeType = typeof ANSWER_SHEET_TYPES[number]
export type AnswerSheetFile = { path: string; fileName: string; mimeType: MimeType; size: number }

const extensions: Record<MimeType, string> = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png' }

export function isAnswerSheetType(type: unknown): type is MimeType {
  return typeof type === 'string' && ANSWER_SHEET_TYPES.some(value => value === type)
}

export function answerSheetExtension(type: MimeType) {
  return extensions[type]
}

export function answerSheetPrefix(ownerId: string, assessmentId: string, studentId: string, attemptId: string) {
  return `${ownerId}/assessment-submissions/${assessmentId}/${studentId}/${attemptId}/answer-sheet/`
}

export function isStoredAnswerSheet(value: unknown, prefix: string): value is AnswerSheetFile {
  if (!value || typeof value !== 'object') return false
  const { path, fileName, mimeType, size } = value as Record<string, unknown>
  if (!isAnswerSheetType(mimeType) || typeof path !== 'string' || !path.startsWith(prefix)) return false
  const name = path.slice(prefix.length)
  return /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(pdf|jpg|png)$/.test(name) && name.endsWith(`.${extensions[mimeType]}`)
    && typeof fileName === 'string' && fileName.length > 0 && fileName.length <= 180
    && typeof size === 'number' && Number.isSafeInteger(size) && size >= 8 && size <= ANSWER_SHEET_MAX_FILE_BYTES
}

export function hasAnswerSheetSignature(type: MimeType, bytes: Uint8Array) {
  if (type === 'application/pdf') return new TextDecoder().decode(bytes.slice(0, 5)) === '%PDF-'
  if (type === 'image/jpeg') return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
  return bytes.slice(0, 8).join(',') === '137,80,78,71,13,10,26,10'
}
