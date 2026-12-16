import { NextResponse } from 'next/server'
import { getActiveStudentAssessment } from '@/lib/student-assessment-access'
import { ANSWER_SHEET_MAX_FILE_BYTES, ANSWER_SHEET_MAX_FILES, ANSWER_SHEET_MAX_TOTAL_BYTES, answerSheetExtension, answerSheetPrefix, hasAnswerSheetSignature, isAnswerSheetType, isStoredAnswerSheet, type AnswerSheetFile } from '@/lib/answer-sheet'

export const runtime = 'nodejs'
const headers = { 'Cache-Control': 'private, no-store' }

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params
  const access = await getActiveStudentAssessment(id)
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.status, headers })
  if (request.headers.get('sec-fetch-site') === 'cross-site') return NextResponse.json({ error: 'Invalid upload origin.' }, { status: 403, headers })
  const { admin, assessment, attempt, studentId } = access

  if (Number(request.headers.get('content-length')) > ANSWER_SHEET_MAX_FILE_BYTES + 64 * 1024) return NextResponse.json({ error: 'Each answer-sheet file can be up to 4 MB.' }, { status: 413, headers })
  const form = await request.formData().catch(() => null)
  const file = form?.get('file')
  if (!(file instanceof File) || file.size < 8 || file.size > ANSWER_SHEET_MAX_FILE_BYTES || !isAnswerSheetType(file.type)) {
    return NextResponse.json({ error: 'Choose a PDF, JPG, or PNG up to 4 MB.' }, { status: 415, headers })
  }
  if (!hasAnswerSheetSignature(file.type, new Uint8Array(await file.slice(0, 8).arrayBuffer()))) {
    return NextResponse.json({ error: 'The file content does not match its selected format.' }, { status: 415, headers })
  }

  const prefix = answerSheetPrefix(assessment.owner_id, assessment.id, studentId, attempt.id)
  const files = Array.isArray(attempt.answer_sheet_files) ? attempt.answer_sheet_files.filter(file => isStoredAnswerSheet(file, prefix)) : []
  if (files.length >= ANSWER_SHEET_MAX_FILES || files.reduce((sum, item) => sum + item.size, file.size) > ANSWER_SHEET_MAX_TOTAL_BYTES) {
    return NextResponse.json({ error: 'Attach up to 8 answer-sheet files, totaling no more than 20 MB.' }, { status: 413, headers })
  }
  const entry: AnswerSheetFile = {
    path: `${prefix}${crypto.randomUUID()}.${answerSheetExtension(file.type)}`,
    fileName: file.name.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 180) || 'Answer sheet',
    mimeType: file.type,
    size: file.size,
  }
  const storage = admin.storage.from('school-textbooks')
  const { error: uploadError } = await storage.upload(entry.path, file, { contentType: entry.mimeType, upsert: false })
  if (uploadError) return NextResponse.json({ error: 'The private upload failed. Please try again.' }, { status: 502, headers })

  const { data, error } = await admin.rpc('append_assessment_answer_sheet', { p_assessment_id: assessment.id, p_student_id: studentId, p_file: entry })
  const attached = Array.isArray(data?.answerSheetFiles) && data.answerSheetFiles.some((item: unknown) => isStoredAnswerSheet(item, prefix) && item.path === entry.path)
  if (error || !attached) {
    if (data?.error && !error) await storage.remove([entry.path])
    if (data?.error === 'limit') return NextResponse.json({ error: 'The answer-sheet upload limit has been reached.' }, { status: 413, headers })
    if (data?.error === 'unavailable') return NextResponse.json({ error: 'This assessment is no longer accepting uploads.' }, { status: 409, headers })
    return NextResponse.json({ error: 'The attachment could not be confirmed. Reload the assessment to check your saved files before trying again.' }, { status: 502, headers })
  }
  const answerSheetFiles = (data.answerSheetFiles as unknown[]).filter(item => isStoredAnswerSheet(item, prefix)).map(item => ({ id: item.path.slice(prefix.length), fileName: item.fileName, size: item.size }))
  return NextResponse.json({ answerSheetFiles }, { status: 201, headers })
}
