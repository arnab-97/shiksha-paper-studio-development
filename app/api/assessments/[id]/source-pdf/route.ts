import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

export const runtime = 'nodejs'
const MAX_FILE_SIZE = 25 * 1024 * 1024

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id: assessmentId } = await context.params
  if (!/^[0-9a-f-]{36}$/i.test(assessmentId)) return NextResponse.json({ error: 'Assessment not found.' }, { status: 404 })
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 })

  const { data: assessment } = await supabase.from('assessments').select('id,owner_id,paper_id,status,question_pdf_path').eq('id', assessmentId).eq('owner_id', user.id).maybeSingle()
  if (!assessment || assessment.status === 'closed') return NextResponse.json({ error: 'This assessment cannot accept a question PDF.' }, { status: 404 })

  let form: FormData
  try { form = await request.formData() } catch { return NextResponse.json({ error: 'The upload could not be read.' }, { status: 400 }) }
  const storage = createAdminClient().storage.from('school-textbooks')
  const directory = `${user.id}/assessment-question-papers/${assessmentId}/`
  const path = `${directory}${crypto.randomUUID()}.pdf`
  const previousPath = assessment.question_pdf_path
  let fileName: string

  if (form.get('source') === 'imported') {
    const { data: questions, error } = await supabase.from('questions').select('textbook_id')
      .eq('paper_id', assessment.paper_id).eq('owner_id', user.id).eq('approval_status', 'approved').not('source_position', 'is', null)
    const sourceIds = [...new Set((questions ?? []).map(question => question.textbook_id))]
    if (error || sourceIds.length !== 1 || !sourceIds[0]) return NextResponse.json({ error: 'There is no single imported PDF for this assessment. Upload the student-facing PDF instead.' }, { status: 409 })
    const { data: source } = await supabase.from('textbooks').select('title,file_path').eq('id', sourceIds[0]).eq('owner_id', user.id).eq('file_type', 'application/pdf').maybeSingle()
    if (!source?.file_path?.startsWith(`${user.id}/`)) return NextResponse.json({ error: 'The original imported PDF could not be found.' }, { status: 404 })
    const { error: copyError } = await storage.copy(source.file_path, path)
    if (copyError) return NextResponse.json({ error: 'The original PDF could not be copied. Upload a student-facing copy instead.' }, { status: 502 })
    fileName = source.title
  } else {
    const file = form.get('file')
    if (!(file instanceof File) || file.type !== 'application/pdf' || file.size < 8 || file.size > MAX_FILE_SIZE) {
      return NextResponse.json({ error: 'Choose a PDF question paper up to 25 MB.' }, { status: 415 })
    }
    const signature = new TextDecoder().decode(await file.slice(0, 5).arrayBuffer())
    if (signature !== '%PDF-') return NextResponse.json({ error: 'The file content is not a valid PDF.' }, { status: 415 })
    const { error: uploadError } = await storage.upload(path, file, { contentType: 'application/pdf', upsert: false })
    if (uploadError) return NextResponse.json({ error: 'The private question PDF upload failed. Please try again.' }, { status: 502 })
    fileName = file.name
  }

  const update = supabase.from('assessments').update({ question_pdf_path: path }).eq('id', assessmentId).eq('owner_id', user.id).neq('status', 'closed')
  if (previousPath) update.eq('question_pdf_path', previousPath)
  else update.is('question_pdf_path', null)
  const { data: attached, error: saveError } = await update.select('id').maybeSingle()
  if (saveError || !attached) {
    if (!saveError) await storage.remove([path])
    return NextResponse.json({ error: 'The PDF attachment could not be confirmed. Refresh to check the current attachment.' }, { status: saveError ? 502 : 409 })
  }

  if (previousPath?.startsWith(directory)) await storage.remove([previousPath])
  return NextResponse.json({ uploaded: true, fileName: fileName.slice(0, 180) }, { status: 201, headers: { 'Cache-Control': 'no-store' } })
}
