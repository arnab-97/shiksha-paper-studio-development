import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import {
  MAX_SHARED_FILE_BYTES,
  MAX_SHARED_FILES,
  MAX_SHARED_RECIPIENTS,
  SHARED_RESOURCE_BUCKET,
  cleanFileName,
  isSharedFileType,
  sharedObjectPath,
} from '@/lib/shared-resources'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type ShareInput = {
  title: string
  description: string | null
  studentIds: string[]
  files: { name: string; type: string; size: number }[]
}
type ParseResult = { ok: true; value: ShareInput } | { ok: false; error: string }

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status })
}

function parseShareInput(body: unknown): ParseResult {
  if (!body || typeof body !== 'object') return { ok: false, error: 'The share details could not be read.' }
  const input = body as Record<string, unknown>
  const title = typeof input.title === 'string' ? input.title.trim() : ''
  const description = typeof input.description === 'string' ? input.description.trim() : ''
  const studentIds = Array.isArray(input.studentIds) ? [...new Set(input.studentIds)] : []
  const rawFiles = Array.isArray(input.files) ? input.files : []

  if (!title || title.length > 160) return { ok: false, error: 'Give the resource a title up to 160 characters.' }
  if (description.length > 1000) return { ok: false, error: 'The description must be 1000 characters or fewer.' }
  if (!studentIds.length || studentIds.length > MAX_SHARED_RECIPIENTS || !studentIds.every(id => typeof id === 'string' && UUID_PATTERN.test(id))) {
    return { ok: false, error: 'Choose at least one student from your roster.' }
  }
  if (!rawFiles.length || rawFiles.length > MAX_SHARED_FILES) {
    return { ok: false, error: `Add between 1 and ${MAX_SHARED_FILES} files.` }
  }

  const files: ShareInput['files'] = []
  for (const raw of rawFiles) {
    const item = (raw ?? {}) as Record<string, unknown>
    const type = typeof item.type === 'string' ? item.type : ''
    const size = typeof item.size === 'number' ? item.size : 0
    const name = cleanFileName(typeof item.name === 'string' ? item.name : '')
    if (!name || !isSharedFileType(type) || !Number.isInteger(size) || size < 1 || size > MAX_SHARED_FILE_BYTES) {
      return { ok: false, error: 'Share PDF, JPG, PNG or WebP files up to 25 MB each.' }
    }
    files.push({ name, type, size })
  }

  return {
    ok: true,
    value: { title, description: description || null, studentIds: studentIds as string[], files },
  }
}

export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return fail('Sign in to share resources.', 401)

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return fail('The share details could not be read.', 400)
  }
  const parsed = parseShareInput(body)
  if (!parsed.ok) return fail(parsed.error, 400)
  const { title, description, studentIds, files } = parsed.value

  const { data: ownedStudents, error: studentsError } = await supabase.from('students').select('id').in('id', studentIds)
  if (studentsError || new Set((ownedStudents ?? []).map(student => student.id)).size !== studentIds.length) {
    return fail('One or more selected students are not in your roster.', 400)
  }

  const { data: resource, error: resourceError } = await supabase
    .from('shared_resources')
    .insert({ owner_id: user.id, title, description })
    .select('id,title')
    .single()
  if (resourceError || !resource) return fail('The resource could not be created. Please try again.', 500)

  const fileRows = files.map((file, position) => {
    const id = crypto.randomUUID()
    return {
      id,
      resource_id: resource.id,
      owner_id: user.id,
      storage_path: sharedObjectPath(user.id, resource.id, id, file.type),
      file_name: file.name,
      file_type: file.type,
      file_size: file.size,
      position,
    }
  })
  const recipientRows = studentIds.map(student_id => ({ resource_id: resource.id, student_id, owner_id: user.id }))

  const [{ error: filesError }, { error: recipientsError }] = await Promise.all([
    supabase.from('shared_resource_files').insert(fileRows),
    supabase.from('shared_resource_recipients').insert(recipientRows),
  ])
  if (filesError || recipientsError) {
    await supabase.from('shared_resources').delete().eq('id', resource.id)
    return fail('The resource could not be saved. Please try again.', 500)
  }

  const admin = createAdminClient()
  const uploads: { path: string; token: string }[] = []
  for (const row of fileRows) {
    const { data, error } = await admin.storage.from(SHARED_RESOURCE_BUCKET).createSignedUploadUrl(row.storage_path)
    if (error || !data) {
      await supabase.from('shared_resources').delete().eq('id', resource.id)
      return fail('Upload could not be prepared. Please try again.', 500)
    }
    uploads.push({ path: data.path, token: data.token })
  }

  return NextResponse.json({ resource: { id: resource.id, title: resource.title }, uploads }, { status: 201 })
}
