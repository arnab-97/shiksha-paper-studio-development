import { NextResponse } from 'next/server'
import { getActiveStudentAssessment } from '@/lib/student-assessment-access'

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
  const { id } = await context.params
  const access = await getActiveStudentAssessment(id)
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.status })
  const { admin, assessment, attempt, studentId } = access

  let form: FormData
  try { form = await request.formData() } catch { return NextResponse.json({ error: 'The upload could not be read.' }, { status: 400 }) }
  const questionId = String(form.get('questionId') ?? '').toLowerCase()
  const file = form.get('file')
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(questionId) || !(file instanceof File) || file.size < 8 || file.size > MAX_FILE_SIZE || !ACCEPTED_TYPES.has(file.type)) {
    return NextResponse.json({ error: 'Choose a PDF, JPG or PNG answer file up to 20 MB.' }, { status: 415 })
  }
  if (!hasValidSignature(file.type, new Uint8Array(await file.slice(0, 8).arrayBuffer()))) {
    return NextResponse.json({ error: 'The file content does not match its selected format.' }, { status: 415 })
  }
  const { data: question } = await admin.from('questions').select('question_type').eq('id', questionId).eq('owner_id', assessment.owner_id).eq('paper_id', assessment.paper_id).eq('approval_status', 'approved').maybeSingle()
  if (!question) return NextResponse.json({ error: 'This question is not part of your assessment.' }, { status: 404 })
  if (['mcq', 'multiple_choice', 'true_false', 'truefalse'].includes(question.question_type.toLowerCase().replace(/[ /-]/g, '_'))) {
    return NextResponse.json({ error: 'This question is answered in the online form, not by upload.' }, { status: 400 })
  }

  const directory = `${assessment.owner_id}/assessment-submissions/${assessment.id}/${studentId}/${attempt.id}/${questionId}`
  const storage = admin.storage.from('school-textbooks')
  const { data: storedFiles, error: storageListError } = await storage.list(directory)
  if (storageListError) return NextResponse.json({ error: 'Your previous answer files could not be checked.' }, { status: 500 })
  const storedBytes = (storedFiles ?? []).reduce((total, object) => total + Number(object.metadata?.size ?? 0), 0)
  if (storedBytes + file.size > MAX_FILE_SIZE) return NextResponse.json({ error: 'Answer files for one question may total up to 20 MB.' }, { status: 413 })

  const extension = file.type === 'application/pdf' ? 'pdf' : file.type === 'image/jpeg' ? 'jpg' : 'png'
  const entry = { path: `${directory}/${crypto.randomUUID()}.${extension}`, fileName: file.name.slice(0, 180) || 'Answer file', mimeType: file.type }
  const { error: uploadError } = await storage.upload(entry.path, file, { contentType: entry.mimeType, upsert: false })
  if (uploadError) return NextResponse.json({ error: 'Your private answer upload failed. Please try again.' }, { status: 500 })

  const { data, error } = await admin.rpc('append_student_exam_response_file', {
    p_assessment_id: assessment.id, p_student_id: studentId, p_question_id: questionId, p_file: entry,
  })
  if (data?.error && !error) await storage.remove([entry.path])
  if (data?.error === 'closed') return NextResponse.json({ error: 'This assessment is no longer accepting answer uploads.' }, { status: 409 })
  if (data?.error === 'not_found') return NextResponse.json({ error: 'Assessment not found.' }, { status: 404 })
  if (data?.error === 'invalid') return NextResponse.json({ error: 'This question is no longer accepting uploads.' }, { status: 400 })
  if (data?.error === 'limit') return NextResponse.json({ error: 'You can attach up to 8 answer files to a question.' }, { status: 409 })
  if (error || !Array.isArray(data?.answerFiles)) return NextResponse.json({ error: 'The attachment could not be confirmed. Reload the assessment before retrying.' }, { status: 502 })
  return NextResponse.json({ uploaded: entry, answerFiles: data.answerFiles }, { status: 201, headers: { 'Cache-Control': 'private, no-store' } })
}
