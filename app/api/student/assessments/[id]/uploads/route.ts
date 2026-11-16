import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getStudentSession } from '@/lib/student-session'

export const runtime = 'nodejs'
const MAX_FILE_SIZE = 20 * 1024 * 1024
const ACCEPTED_TYPES = new Set(['application/pdf', 'image/jpeg', 'image/png'])

function hasValidSignature(type: string, bytes: Uint8Array) {
  if (type === 'application/pdf') return new TextDecoder().decode(bytes.slice(0, 5)) === '%PDF-'
  if (type === 'image/jpeg') return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
  if (type === 'image/png') return bytes.slice(0, 8).join(',') === '137,80,78,71,13,10,26,10'
  return false
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getStudentSession()
  if (!session) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 })
  const { id: assessmentId } = await context.params
  if (!/^[0-9a-f-]{36}$/i.test(assessmentId)) return NextResponse.json({ error: 'Assessment not found.' }, { status: 404 })

  let form: FormData
  try { form = await request.formData() } catch { return NextResponse.json({ error: 'The upload could not be read.' }, { status: 400 }) }
  const questionId = String(form.get('questionId') ?? '')
  const file = form.get('file')
  if (!/^[0-9a-f-]{36}$/i.test(questionId) || !(file instanceof File) || file.size < 8 || file.size > MAX_FILE_SIZE || !ACCEPTED_TYPES.has(file.type)) {
    return NextResponse.json({ error: 'Choose a PDF, JPG or PNG answer file up to 20 MB.' }, { status: 415 })
  }
  if (!hasValidSignature(file.type, new Uint8Array(await file.slice(0, 8).arrayBuffer()))) {
    return NextResponse.json({ error: 'The file content does not match its selected format.' }, { status: 415 })
  }

  const admin = createAdminClient()
  const [{ data: assessment }, { data: attempt }, { data: student }, { data: assignment }, { data: question }] = await Promise.all([
    admin.from('assessments').select('id,owner_id,paper_id,status').eq('id', assessmentId).maybeSingle(),
    admin.from('student_attempts').select('id,status,started_at').eq('assessment_id', assessmentId).eq('student_id', session.studentId).maybeSingle(),
    admin.from('students').select('id,owner_id,is_active').eq('id', session.studentId).maybeSingle(),
    admin.from('assessment_assignments').select('id').eq('assessment_id', assessmentId).eq('student_id', session.studentId).maybeSingle(),
    admin.from('questions').select('id,question_type,owner_id').eq('id', questionId).maybeSingle(),
  ])
  if (!assessment || !attempt || !student?.is_active || assessment.owner_id !== student.owner_id || !assignment || !question || question.owner_id !== student.owner_id) {
    return NextResponse.json({ error: 'Assessment or question not found.' }, { status: 404 })
  }
  if (question && question.owner_id === student.owner_id) {
    const { data: paperQuestion } = await admin.from('questions').select('id').eq('id', question.id).eq('paper_id', assessment.paper_id).eq('approval_status', 'approved').maybeSingle()
    if (!paperQuestion) return NextResponse.json({ error: 'This question is not part of your assessment.' }, { status: 404 })
  }
  const { data: paper } = await admin.from('question_papers').select('duration_minutes,owner_id').eq('id', assessment.paper_id).maybeSingle()
  const deadline = new Date(attempt.started_at).getTime() + (paper?.duration_minutes ?? 60) * 60_000
  if (attempt.status !== 'in_progress' || paper?.owner_id !== assessment.owner_id || Date.now() >= deadline) {
    return NextResponse.json({ error: 'This assessment is no longer accepting answer uploads.' }, { status: 409 })
  }
  const normalizedType = question.question_type.toLocaleLowerCase().replace(/[ -]/g, '_')
  if (['mcq', 'multiple_choice', 'true_false', 'truefalse'].includes(normalizedType)) {
    return NextResponse.json({ error: 'This question is answered in the online form, not by upload.' }, { status: 400 })
  }

  const { data: current } = await admin.from('student_responses').select('response').eq('attempt_id', attempt.id).eq('question_id', questionId).maybeSingle()
  const currentResponse = current?.response
  const currentObject = currentResponse && typeof currentResponse === 'object' && !Array.isArray(currentResponse) ? currentResponse as Record<string, unknown> : {}
  const existingText = typeof currentResponse === 'string' ? currentResponse : typeof currentObject.text === 'string' ? currentObject.text : ''
  const existingImages = Array.isArray(currentObject.answerFiles) ? currentObject.answerFiles.filter((image): image is { path: string; fileName: string; mimeType: string } => {
    if (!image || typeof image !== 'object') return false
    const item = image as Record<string, unknown>
    return typeof item.path === 'string' && typeof item.fileName === 'string' && typeof item.mimeType === 'string' && item.path.startsWith(`${student.owner_id}/assessment-submissions/${assessmentId}/${student.id}/${attempt.id}/${questionId}/`)
  }) : []
  if (existingImages.length >= 8) return NextResponse.json({ error: 'You can attach up to 8 answer files to a question.' }, { status: 409 })
  const directory = `${student.owner_id}/assessment-submissions/${assessmentId}/${student.id}/${attempt.id}/${questionId}`
  const { data: storedFiles, error: storageListError } = await admin.storage.from('school-textbooks').list(directory)
  if (storageListError) return NextResponse.json({ error: 'Your previous answer files could not be checked.' }, { status: 500 })
  const storedBytes = (storedFiles ?? []).reduce((total, object) => total + Number(object.metadata?.size ?? 0), 0)
  if (storedBytes + file.size > MAX_FILE_SIZE) return NextResponse.json({ error: 'Answer files for one question may total up to 20 MB.' }, { status: 413 })

  const extension = file.type === 'application/pdf' ? 'pdf' : file.type === 'image/jpeg' ? 'jpg' : 'png'
  const filePath = `${student.owner_id}/assessment-submissions/${assessmentId}/${student.id}/${attempt.id}/${questionId}/${crypto.randomUUID()}.${extension}`
  const { error: uploadError } = await admin.storage.from('school-textbooks').upload(filePath, file, { contentType: file.type, upsert: false })
  if (uploadError) return NextResponse.json({ error: 'Your private answer upload failed. Please try again.' }, { status: 500 })

  const answerFiles = [...existingImages, { path: filePath, fileName: file.name.slice(0, 180), mimeType: file.type }]
  const { error: saveError } = await admin.from('student_responses').upsert({
    attempt_id: attempt.id,
    question_id: questionId,
    response: { text: existingText, answerFiles },
    updated_at: new Date().toISOString(),
  }, { onConflict: 'attempt_id,question_id' })
  if (saveError) {
    await admin.storage.from('school-textbooks').remove([filePath])
    return NextResponse.json({ error: 'The answer upload was received but could not be attached to your response.' }, { status: 500 })
  }

  return NextResponse.json({ uploaded: { path: filePath, fileName: file.name.slice(0, 180), mimeType: file.type }, answerFiles }, { status: 201, headers: { 'Cache-Control': 'no-store' } })
}
