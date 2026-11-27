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

  const { data: assessment } = await supabase.from('assessments').select('id,owner_id,status,question_pdf_path').eq('id', assessmentId).eq('owner_id', user.id).maybeSingle()
  if (!assessment || assessment.status === 'closed') return NextResponse.json({ error: 'This assessment cannot accept a question PDF.' }, { status: 404 })

  let form: FormData
  try { form = await request.formData() } catch { return NextResponse.json({ error: 'The upload could not be read.' }, { status: 400 }) }
  const file = form.get('file')
  if (!(file instanceof File) || file.type !== 'application/pdf' || file.size < 8 || file.size > MAX_FILE_SIZE) {
    return NextResponse.json({ error: 'Choose a PDF question paper up to 25 MB.' }, { status: 415 })
  }
  const signature = new TextDecoder().decode(await file.slice(0, 5).arrayBuffer())
  if (signature !== '%PDF-') return NextResponse.json({ error: 'The file content is not a valid PDF.' }, { status: 415 })

  const admin = createAdminClient()
  const directory = `${user.id}/assessment-question-papers/${assessmentId}`
  const path = `${directory}/${crypto.randomUUID()}.pdf`
  const { error: uploadError } = await admin.storage.from('school-textbooks').upload(path, file, { contentType: 'application/pdf', upsert: false })
  if (uploadError) return NextResponse.json({ error: 'The private question PDF upload failed. Please try again.' }, { status: 500 })

  const { error: saveError } = await supabase.from('assessments').update({ question_pdf_path: path }).eq('id', assessmentId).eq('owner_id', user.id)
  if (saveError) {
    await admin.storage.from('school-textbooks').remove([path])
    return NextResponse.json({ error: 'The file uploaded but could not be attached to this assessment.' }, { status: 500 })
  }

  const previousPath = assessment.question_pdf_path
  if (previousPath?.startsWith(`${user.id}/assessment-question-papers/${assessmentId}/`)) {
    await admin.storage.from('school-textbooks').remove([previousPath])
  }

  return NextResponse.json({ uploaded: true, fileName: file.name.slice(0, 180) }, { status: 201, headers: { 'Cache-Control': 'no-store' } })
}
