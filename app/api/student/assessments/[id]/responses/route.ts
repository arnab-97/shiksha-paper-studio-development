import { NextResponse } from 'next/server'
import { getActiveStudentAssessment } from '@/lib/student-assessment-access'

const validId = (value: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)
const headers = { 'Cache-Control': 'private, no-store' }
const closed = () => NextResponse.json({ code: 'exam_closed', error: 'This assessment is no longer accepting answers. You can submit your saved answers.' }, { status: 409, headers })

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params
  const loaded = await getActiveStudentAssessment(id)
  if ('error' in loaded) return NextResponse.json({ error: loaded.error }, { status: loaded.status, headers })
  const { admin, assessment, attempt, durationMinutes } = loaded
  const [{ data: questions, error: questionError }, { data: responses, error: responseError }] = await Promise.all([
    admin.from('questions').select('id,question_text,question_type,options,marks').eq('owner_id', assessment.owner_id).eq('paper_id', assessment.paper_id).eq('approval_status', 'approved').order('created_at', { ascending: true }),
    admin.from('student_responses').select('question_id,response').eq('attempt_id', attempt.id),
  ])
  if (questionError || responseError) return NextResponse.json({ error: 'Answers could not be loaded.' }, { status: 500, headers })
  return NextResponse.json({ attempt: { id: attempt.id, status: attempt.status, started_at: attempt.started_at, paused_seconds: attempt.paused_seconds }, durationMinutes, questions, responses }, { headers })
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params
  const loaded = await getActiveStudentAssessment(id)
  if ('error' in loaded) return loaded.status === 409 ? closed() : NextResponse.json({ error: loaded.error }, { status: loaded.status, headers })
  const { admin, assessment, attempt, studentId } = loaded
  const body = await request.json().catch(() => null) as { responses?: unknown } | null
  if (!Array.isArray(body?.responses) || body.responses.length > 200) return NextResponse.json({ error: 'Responses are invalid.' }, { status: 400, headers })
  const updates = body.responses as Array<{ questionId?: unknown; response?: unknown } | null>
  if (updates.some(item => !item || typeof item.questionId !== 'string' || !validId(item.questionId) || item.response === undefined || JSON.stringify(item.response).length > 12_000)) return NextResponse.json({ error: 'Responses are invalid.' }, { status: 400, headers })
  if (new Set(updates.map(item => String(item?.questionId).toLowerCase())).size !== updates.length) return NextResponse.json({ error: 'Question IDs must be unique.' }, { status: 400, headers })

  const ownerPrefix = `${assessment.owner_id}/assessment-submissions/${assessment.id}/${studentId}/${attempt.id}/`
  const sanitizedUpdates = updates.map(item => {
    const questionId = String(item?.questionId).toLowerCase()
    const value = item?.response
    if (typeof value === 'string') return { question_id: questionId, response: value }
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null
    const object = value as Record<string, unknown>
    const text = typeof object.text === 'string' ? object.text.slice(0, 10_000) : ''
    const files = Array.isArray(object.answerFiles) ? object.answerFiles : []
    if (files.length > 8 || files.some(file => {
      if (!file || typeof file !== 'object') return true
      const path = (file as Record<string, unknown>).path
      const prefix = `${ownerPrefix}${questionId}/`
      return typeof path !== 'string' || !path.startsWith(prefix) || !/^[0-9a-f-]{36}\.(pdf|jpg|png)$/.test(path.slice(prefix.length))
    })) return null
    const answerFiles = files.map(file => {
      const image = file as Record<string, unknown>
      return { path: String(image.path), fileName: typeof image.fileName === 'string' ? image.fileName.slice(0, 180) : 'Answer file', mimeType: ['application/pdf', 'image/jpeg', 'image/png'].includes(String(image.mimeType)) ? String(image.mimeType) : 'application/octet-stream' }
    })
    return { question_id: questionId, response: { text, answerFiles } }
  })
  if (sanitizedUpdates.some(item => item === null)) return NextResponse.json({ error: 'Answer text or uploaded file references are invalid.' }, { status: 400, headers })

  const { data, error } = await admin.rpc('save_student_exam_responses', { p_assessment_id: assessment.id, p_student_id: studentId, p_updates: sanitizedUpdates })
  if (data?.error === 'closed') return closed()
  if (data?.error === 'not_found') return NextResponse.json({ error: 'Assessment not found.' }, { status: 404, headers })
  if (data?.error === 'invalid') return NextResponse.json({ error: 'One or more questions are unavailable.' }, { status: 400, headers })
  if (error || !Number.isInteger(data?.saved)) return NextResponse.json({ error: 'Some answers could not be saved. Please retry.' }, { status: 500, headers })
  return NextResponse.json({ saved: data.saved }, { headers })
}
