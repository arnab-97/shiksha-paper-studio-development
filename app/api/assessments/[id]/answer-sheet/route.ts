import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { answerSheetPrefix, isStoredAnswerSheet } from '@/lib/answer-sheet'

const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const headers = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' }

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return Response.json({ error: 'Sign in required.' }, { status: 401, headers })
  const { searchParams } = new URL(request.url)
  const attemptId = searchParams.get('attempt') ?? ''
  const fileId = searchParams.get('file') ?? ''
  const notFound = () => Response.json({ error: 'Answer sheet not found.' }, { status: 404, headers })
  if (!uuid.test(id) || !uuid.test(attemptId) || fileId.length > 40) return notFound()
  const { data: assessment } = await supabase.from('assessments').select('id').eq('id', id).eq('owner_id', user.id).maybeSingle()
  if (!assessment) return notFound()
  const { data: attempt } = await supabase.from('student_attempts').select('id,student_id,answer_sheet_files').eq('assessment_id', id).eq('id', attemptId).in('status', ['submitted', 'evaluated']).maybeSingle()
  if (!attempt || !Array.isArray(attempt.answer_sheet_files)) return notFound()
  const { data: student } = await supabase.from('students').select('id').eq('id', attempt.student_id).eq('owner_id', user.id).maybeSingle()
  if (!student) return notFound()
  const prefix = answerSheetPrefix(user.id, id, student.id, attempt.id)
  const file = (attempt.answer_sheet_files as unknown[]).find(item => isStoredAnswerSheet(item, prefix) && item.path === `${prefix}${fileId}`)
  if (!isStoredAnswerSheet(file, prefix)) return notFound()
  const { data } = await createAdminClient().storage.from('school-textbooks').createSignedUrl(file.path, 60, { download: file.fileName })
  if (!data?.signedUrl) return notFound()
  return new Response(null, { status: 303, headers: { ...headers, Location: data.signedUrl } })
}
