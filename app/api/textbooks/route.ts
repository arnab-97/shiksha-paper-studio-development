import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

const MAX_FILE_SIZE = 25 * 1024 * 1024
const acceptedTypes = new Set(['application/pdf', 'image/jpeg', 'image/png'])

function hasValidSignature(type: string, bytes: Uint8Array) {
  if (type === 'application/pdf') return new TextDecoder().decode(bytes.slice(0, 5)) === '%PDF-'
  if (type === 'image/jpeg') return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
  if (type === 'image/png') return bytes.slice(0, 8).join(',') === '137,80,78,71,13,10,26,10'
  return false
}

export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sign in to upload a textbook.' }, { status: 401 })

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return NextResponse.json({ error: 'The upload could not be read.' }, { status: 400 })
  }

  const file = form.get('file')
  const title = String(form.get('title') ?? '').trim()
  const board = String(form.get('board') ?? '').trim()
  const subject = String(form.get('subject') ?? '').trim()
  const medium = String(form.get('medium') ?? '').trim()
  const classLevel = Number(form.get('class_level'))
  const session = String(form.get('academic_session') ?? '').trim()

  if (!(file instanceof File) || !title || title.length > 160 || !board || board.length > 80 || !subject || subject.length > 80 || !medium || !Number.isInteger(classLevel) || classLevel < 1 || classLevel > 12 || session.length > 40) {
    return NextResponse.json({ error: 'Check the document details and try again.' }, { status: 400 })
  }
  if (file.size < 8 || file.size > MAX_FILE_SIZE || !acceptedTypes.has(file.type)) {
    return NextResponse.json({ error: 'Choose a PDF, JPG or PNG file up to 25 MB.' }, { status: 415 })
  }

  const bytes = new Uint8Array(await file.slice(0, 8).arrayBuffer())
  if (!hasValidSignature(file.type, bytes)) {
    return NextResponse.json({ error: 'The file content does not match its selected format.' }, { status: 415 })
  }

  const extension = file.type === 'application/pdf' ? 'pdf' : file.type === 'image/jpeg' ? 'jpg' : 'png'
  const filePath = `${user.id}/${crypto.randomUUID()}.${extension}`
  const { error: uploadError } = await supabase.storage.from('school-textbooks').upload(filePath, file, { contentType: file.type, upsert: false })
  if (uploadError) return NextResponse.json({ error: 'The private upload failed. Please try again.' }, { status: 500 })

  const { data: textbook, error: insertError } = await supabase.from('textbooks').insert({
    owner_id: user.id,
    title,
    board,
    class_level: classLevel,
    subject,
    medium,
    academic_session: session || null,
    file_path: filePath,
    file_type: file.type,
    status: 'uploaded',
  }).select('id,title,status,created_at').single()

  if (insertError) {
    await supabase.storage.from('school-textbooks').remove([filePath])
    return NextResponse.json({ error: 'The document could not be added to your library.' }, { status: 500 })
  }

  return NextResponse.json({ textbook }, { status: 201 })
}
