import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getStudentSession } from '@/lib/student-session'

const validId = (value: string) => /^[0-9a-f-]{36}$/i.test(value)

async function loadAttempt(assessmentId: string, studentId: string) {
  const admin = createAdminClient()
  const [{ data: assessment }, { data: attempt }] = await Promise.all([
    admin.from('assessments').select('id,owner_id,paper_id,status').eq('id', assessmentId).maybeSingle(),
    admin.from('student_attempts').select('id,status,started_at,paused_seconds').eq('assessment_id', assessmentId).eq('student_id', studentId).maybeSingle(),
  ])
  const { data: student } = await admin.from('students').select('id,owner_id,is_active').eq('id', studentId).maybeSingle()
  if (!assessment || !attempt || !student?.is_active || assessment.owner_id !== student.owner_id) return { admin, assessment: null, attempt: null, durationMinutes: 0 }
  const { data: assignment } = await admin.from('assessment_assignments').select('id').eq('assessment_id', assessmentId).eq('student_id', studentId).maybeSingle()
  if (!assignment) return { admin, assessment: null, attempt: null, durationMinutes: 0 }
  const { data: paper } = await admin.from('question_papers').select('duration_minutes,owner_id').eq('id', assessment.paper_id).maybeSingle()
  if (paper?.owner_id !== assessment.owner_id) return { admin, assessment: null, attempt: null, durationMinutes: 0 }
  return { admin, assessment, attempt, durationMinutes: paper?.duration_minutes ?? 60 }
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getStudentSession()
  if (!session) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 })
  const { id } = await context.params
  if (!validId(id)) return NextResponse.json({ error: 'Assessment not found.' }, { status: 404 })
  const loaded = await loadAttempt(id, session.studentId)
  if (!loaded.assessment || !loaded.attempt) return NextResponse.json({ error: 'Assessment not found.' }, { status: 404 })
  const { data: questions } = await loaded.admin.from('questions').select('id,question_text,question_type,options,marks').eq('owner_id', loaded.assessment.owner_id).eq('paper_id', loaded.assessment.paper_id).eq('approval_status', 'approved').order('created_at', { ascending: true })
  const { data: responses } = await loaded.admin.from('student_responses').select('question_id,response').eq('attempt_id', loaded.attempt.id)
  return NextResponse.json({ attempt: loaded.attempt, durationMinutes: loaded.durationMinutes, questions: questions ?? [], responses: responses ?? [] }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getStudentSession()
  if (!session) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 })
  const { id } = await context.params
  if (!validId(id)) return NextResponse.json({ error: 'Assessment not found.' }, { status: 404 })
  const body = await request.json().catch(() => null) as { responses?: unknown } | null
  if (!Array.isArray(body?.responses) || body.responses.length > 200) return NextResponse.json({ error: 'Responses are invalid.' }, { status: 400 })
  const updates = body.responses as Array<{ questionId?: unknown; response?: unknown }>
  if (updates.some(item => typeof item.questionId !== 'string' || !validId(item.questionId) || item.response === undefined || JSON.stringify(item.response).length > 12_000)) return NextResponse.json({ error: 'Responses are invalid.' }, { status: 400 })
  if (new Set(updates.map(item => item.questionId)).size !== updates.length) return NextResponse.json({ error: 'Question IDs must be unique.' }, { status: 400 })

  const loaded = await loadAttempt(id, session.studentId)
  if (!loaded.assessment || !loaded.attempt) return NextResponse.json({ error: 'Assessment not found.' }, { status: 404 })
  if (loaded.attempt.status !== 'in_progress') return NextResponse.json({ error: 'This attempt is no longer open.' }, { status: 409 })
  const deadline = new Date(loaded.attempt.started_at).getTime() + loaded.durationMinutes * 60_000 + Math.max(0, Number(loaded.attempt.paused_seconds) || 0) * 1000
  if (deadline <= Date.now()) return NextResponse.json({ error: 'Time is up. Submit your assessment to finalize it.' }, { status: 409 })
  const questionIds = updates.map(item => String(item.questionId))
  const { data: validQuestions } = questionIds.length ? await loaded.admin.from('questions').select('id').eq('owner_id', loaded.assessment.owner_id).eq('paper_id', loaded.assessment.paper_id).eq('approval_status', 'approved').in('id', questionIds) : { data: [] }
  if ((validQuestions?.length ?? 0) !== questionIds.length) return NextResponse.json({ error: 'One or more questions are unavailable.' }, { status: 400 })

  const ownerPrefix = `${loaded.assessment.owner_id}/assessment-submissions/${id}/${session.studentId}/${loaded.attempt.id}/`
  const sanitizedUpdates = updates.map(item => {
    const questionId = String(item.questionId)
    const value = item.response
    if (typeof value === 'string') return { question_id: questionId, response: value }
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null
    const object = value as Record<string, unknown>
    const text = typeof object.text === 'string' ? object.text.slice(0, 10_000) : ''
    const files = Array.isArray(object.answerFiles) ? object.answerFiles : []
    if (files.length > 8 || files.some(file => {
      if (!file || typeof file !== 'object') return true
      const path = (file as Record<string, unknown>).path
      return typeof path !== 'string' || !path.startsWith(`${ownerPrefix}${questionId}/`)
    })) return null
    const answerFiles = files.map(file => {
      const image = file as Record<string, unknown>
      return { path: String(image.path), fileName: typeof image.fileName === 'string' ? image.fileName.slice(0, 180) : 'Answer file', mimeType: ['application/pdf', 'image/jpeg', 'image/png'].includes(String(image.mimeType)) ? String(image.mimeType) : 'application/octet-stream' }
    })
    return { question_id: questionId, response: { text, answerFiles } }
  })
  if (sanitizedUpdates.some(item => item === null)) return NextResponse.json({ error: 'Answer text or uploaded file references are invalid.' }, { status: 400 })

  if (updates.length) {
    const { error } = await loaded.admin.from('student_responses').upsert(
      sanitizedUpdates.map(item => ({
        attempt_id: loaded.attempt!.id,
        question_id: item!.question_id,
        response: item!.response,
        updated_at: new Date().toISOString(),
      })),
      { onConflict: 'attempt_id,question_id' },
    )
    if (error) return NextResponse.json({ error: 'Some answers could not be saved. Please retry.' }, { status: 500 })
  }
  return NextResponse.json({ saved: updates.length }, { headers: { 'Cache-Control': 'no-store' } })
}
