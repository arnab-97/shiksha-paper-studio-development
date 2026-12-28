import { educatorJson, foreignEducatorRequest, getSignedInEducator, readEducatorJson, UUID_PATTERN } from '@/lib/educator-auth'
import type { createAdminClient } from '@/lib/supabase/admin'
import { syllabusNotesLimit } from '@/lib/teaching-material'

type Admin = ReturnType<typeof createAdminClient>

const STATUSES = ['active', 'archived'] as const
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const MAX_TOPICS = 16

function cleanText(value: unknown, min: number, max: number) {
  if (typeof value !== 'string') return null
  const text = value.trim().replace(/\s+/g, ' ')
  return text.length >= min && text.length <= max ? text : null
}

function cleanNotes(value: unknown) {
  if (value === undefined || value === null) return ''
  if (typeof value !== 'string') return null
  const text = value.replace(/\r\n/g, '\n').trim()
  return text.length <= syllabusNotesLimit ? text : null
}

function cleanTopics(value: unknown) {
  const raw = typeof value === 'string' ? value.split(/[,\n]/) : Array.isArray(value) ? value : null
  if (!raw) return null
  const topics = [...new Set(raw.map(item => typeof item === 'string' ? item.trim().replace(/\s+/g, ' ') : '').filter(Boolean))]
  if (topics.length > MAX_TOPICS || topics.some(topic => topic.length > 80)) return null
  return topics
}

function cleanDate(value: unknown) {
  if (value === undefined || value === null || value === '') return null
  if (typeof value !== 'string' || !DATE_PATTERN.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00Z`))) return undefined
  return value
}

function cleanClass(value: unknown) {
  const number = typeof value === 'number' ? value : typeof value === 'string' && /^\d{1,2}$/.test(value) ? Number(value) : NaN
  return Number.isInteger(number) && number >= 1 && number <= 12 ? number : null
}

async function ownedSyllabus(admin: Admin, id: string, ownerId: string) {
  if (!UUID_PATTERN.test(id)) return null
  const { data } = await admin.from('syllabi').select('id,owner_id,class_level').eq('id', id).eq('owner_id', ownerId).maybeSingle()
  return data ?? null
}

export async function GET() {
  const educator = await getSignedInEducator()
  if (!educator) return educatorJson({ error: 'Sign in to manage syllabi.' }, 401)
  const { data, error } = await educator.admin
    .from('syllabi')
    .select('id,class_level,section,subject,title,status,position,created_at,updated_at,syllabus_chapters(id,title,topics,learning_notes,target_date,position,created_at,updated_at)')
    .eq('owner_id', educator.id)
    .order('class_level').order('position').order('id')
  if (error) return educatorJson({ error: 'Syllabi could not be loaded.' }, 503)
  const syllabi = (data ?? []).map(syllabus => ({
    ...syllabus,
    chapters: [...(syllabus.syllabus_chapters ?? [])].sort((a, b) => (a.position ?? 0) - (b.position ?? 0)),
  }))
  return educatorJson({ syllabi })
}

export async function POST(request: Request) {
  if (foreignEducatorRequest(request)) return educatorJson({ error: 'Forbidden.' }, 403)
  const educator = await getSignedInEducator()
  if (!educator) return educatorJson({ error: 'Sign in to manage syllabi.' }, 401)
  const body = await readEducatorJson(request)
  if (!body) return educatorJson({ error: 'Invalid request.' }, 400)
  const { admin } = educator

  if (body.action === 'create-syllabus') {
    const classLevel = cleanClass(body.classLevel)
    const subject = cleanText(body.subject, 2, 60)
    const title = cleanText(body.title, 2, 100)
    const section = body.section === undefined || body.section === null || body.section === '' ? null : cleanText(body.section, 1, 10)
    if (!classLevel || !subject || !title || (body.section && !section)) return educatorJson({ error: 'Add a class, subject and title to create a syllabus.' }, 400)
    const { data: last } = await admin.from('syllabi').select('position').eq('owner_id', educator.id).eq('class_level', classLevel).order('position', { ascending: false }).limit(1).maybeSingle()
    const { data, error } = await admin.from('syllabi').insert({ owner_id: educator.id, class_level: classLevel, section, subject, title, position: (last?.position ?? -1) + 1 }).select('id,class_level,section,subject,title,status,position,created_at,updated_at').maybeSingle()
    if (error || !data) return educatorJson({ error: 'The syllabus could not be saved.' }, 503)
    return educatorJson({ syllabus: { ...data, chapters: [] } }, 201)
  }

  if (body.action === 'create-chapter') {
    const syllabusId = typeof body.syllabusId === 'string' ? body.syllabusId : ''
    const syllabus = await ownedSyllabus(admin, syllabusId, educator.id)
    if (!syllabus) return educatorJson({ error: 'Syllabus not found.' }, 404)
    const title = cleanText(body.title, 2, 120)
    const topics = cleanTopics(body.topics ?? [])
    const notes = cleanNotes(body.learningNotes)
    const targetDate = cleanDate(body.targetDate)
    if (!title || !topics || notes === null || targetDate === undefined) return educatorJson({ error: 'Check the chapter title, topics, notes and target date.' }, 400)
    const { data: last } = await admin.from('syllabus_chapters').select('position').eq('syllabus_id', syllabus.id).order('position', { ascending: false }).limit(1).maybeSingle()
    const { data, error } = await admin.from('syllabus_chapters').insert({ syllabus_id: syllabus.id, title, topics, learning_notes: notes, target_date: targetDate, position: (last?.position ?? -1) + 1 }).select('id,title,topics,learning_notes,target_date,position,created_at,updated_at').maybeSingle()
    if (error || !data) return educatorJson({ error: 'The chapter could not be saved.' }, 503)
    await admin.from('syllabi').update({ updated_at: new Date().toISOString() }).eq('id', syllabus.id).eq('owner_id', educator.id)
    return educatorJson({ chapter: data }, 201)
  }

  if (body.action === 'reorder-syllabi' || body.action === 'reorder-chapters') {
    const ids = Array.isArray(body.ids) ? body.ids.filter((id): id is string => typeof id === 'string' && UUID_PATTERN.test(id)).slice(0, 200) : []
    if (!ids.length) return educatorJson({ error: 'Nothing to reorder.' }, 400)
    if (body.action === 'reorder-syllabi') {
      const { data: owned } = await admin.from('syllabi').select('id').eq('owner_id', educator.id).in('id', ids)
      const allowed = new Set((owned ?? []).map(row => row.id as string))
      if (allowed.size !== ids.length) return educatorJson({ error: 'Syllabus not found.' }, 404)
      await Promise.all(ids.map((id, position) => admin.from('syllabi').update({ position, updated_at: new Date().toISOString() }).eq('id', id).eq('owner_id', educator.id)))
      return educatorJson({ ok: true })
    }
    const syllabusId = typeof body.syllabusId === 'string' ? body.syllabusId : ''
    const syllabus = await ownedSyllabus(admin, syllabusId, educator.id)
    if (!syllabus) return educatorJson({ error: 'Syllabus not found.' }, 404)
    const { data: owned } = await admin.from('syllabus_chapters').select('id').eq('syllabus_id', syllabus.id).in('id', ids)
    const allowed = new Set((owned ?? []).map(row => row.id as string))
    if (allowed.size !== ids.length) return educatorJson({ error: 'Chapter not found.' }, 404)
    await Promise.all(ids.map((id, position) => admin.from('syllabus_chapters').update({ position, updated_at: new Date().toISOString() }).eq('id', id).eq('syllabus_id', syllabus.id)))
    await admin.from('syllabi').update({ updated_at: new Date().toISOString() }).eq('id', syllabus.id).eq('owner_id', educator.id)
    return educatorJson({ ok: true })
  }

  return educatorJson({ error: 'Unknown syllabus action.' }, 400)
}

export async function PATCH(request: Request) {
  if (foreignEducatorRequest(request)) return educatorJson({ error: 'Forbidden.' }, 403)
  const educator = await getSignedInEducator()
  if (!educator) return educatorJson({ error: 'Sign in to manage syllabi.' }, 401)
  const body = await readEducatorJson(request)
  if (!body) return educatorJson({ error: 'Invalid request.' }, 400)
  const { admin } = educator

  if (body.action === 'update-syllabus') {
    const syllabus = await ownedSyllabus(admin, typeof body.id === 'string' ? body.id : '', educator.id)
    if (!syllabus) return educatorJson({ error: 'Syllabus not found.' }, 404)
    const update: Record<string, unknown> = { updated_at: new Date().toISOString() }
    if (body.title !== undefined) { const title = cleanText(body.title, 2, 100); if (!title) return educatorJson({ error: 'Enter a syllabus title.' }, 400); update.title = title }
    if (body.subject !== undefined) { const subject = cleanText(body.subject, 2, 60); if (!subject) return educatorJson({ error: 'Enter a subject.' }, 400); update.subject = subject }
    if (body.classLevel !== undefined) { const classLevel = cleanClass(body.classLevel); if (!classLevel) return educatorJson({ error: 'Choose a class.' }, 400); update.class_level = classLevel }
    if (body.section !== undefined) { if (body.section === null || body.section === '') update.section = null; else { const section = cleanText(body.section, 1, 10); if (!section) return educatorJson({ error: 'Enter a section.' }, 400); update.section = section } }
    if (body.status !== undefined) { if (!STATUSES.includes(body.status as typeof STATUSES[number])) return educatorJson({ error: 'Unknown syllabus status.' }, 400); update.status = body.status }
    if (Object.keys(update).length === 1) return educatorJson({ error: 'Nothing to update.' }, 400)
    const { data, error } = await admin.from('syllabi').update(update).eq('id', syllabus.id).eq('owner_id', educator.id).select('id,class_level,section,subject,title,status,position,created_at,updated_at').maybeSingle()
    if (error || !data) return educatorJson({ error: 'The syllabus could not be updated.' }, 503)
    return educatorJson({ syllabus: data })
  }

  if (body.action === 'update-chapter') {
    if (typeof body.id !== 'string' || !UUID_PATTERN.test(body.id)) return educatorJson({ error: 'Chapter not found.' }, 404)
    const { data: chapter } = await admin.from('syllabus_chapters').select('id,syllabus_id').eq('id', body.id).maybeSingle()
    if (!chapter) return educatorJson({ error: 'Chapter not found.' }, 404)
    const syllabus = await ownedSyllabus(admin, chapter.syllabus_id as string, educator.id)
    if (!syllabus) return educatorJson({ error: 'Chapter not found.' }, 404)
    const update: Record<string, unknown> = { updated_at: new Date().toISOString() }
    if (body.title !== undefined) { const title = cleanText(body.title, 2, 120); if (!title) return educatorJson({ error: 'Enter a chapter title.' }, 400); update.title = title }
    if (body.topics !== undefined) { const topics = cleanTopics(body.topics); if (!topics) return educatorJson({ error: 'Check the topic list.' }, 400); update.topics = topics }
    if (body.learningNotes !== undefined) { const notes = cleanNotes(body.learningNotes); if (notes === null) return educatorJson({ error: 'Learning notes are too long.' }, 400); update.learning_notes = notes }
    if (body.targetDate !== undefined) { const targetDate = cleanDate(body.targetDate); if (targetDate === undefined) return educatorJson({ error: 'Choose a valid target date.' }, 400); update.target_date = targetDate }
    if (Object.keys(update).length === 1) return educatorJson({ error: 'Nothing to update.' }, 400)
    const { data, error } = await admin.from('syllabus_chapters').update(update).eq('id', chapter.id).eq('syllabus_id', syllabus.id).select('id,title,topics,learning_notes,target_date,position,created_at,updated_at').maybeSingle()
    if (error || !data) return educatorJson({ error: 'The chapter could not be updated.' }, 503)
    await admin.from('syllabi').update({ updated_at: new Date().toISOString() }).eq('id', syllabus.id).eq('owner_id', educator.id)
    return educatorJson({ chapter: data })
  }

  return educatorJson({ error: 'Unknown syllabus action.' }, 400)
}

export async function DELETE(request: Request) {
  if (foreignEducatorRequest(request)) return educatorJson({ error: 'Forbidden.' }, 403)
  const educator = await getSignedInEducator()
  if (!educator) return educatorJson({ error: 'Sign in to manage syllabi.' }, 401)
  const params = new URL(request.url).searchParams
  const syllabusId = params.get('syllabus') ?? ''
  const chapterId = params.get('chapter') ?? ''
  if (syllabusId) {
    const syllabus = await ownedSyllabus(educator.admin, syllabusId, educator.id)
    if (!syllabus) return educatorJson({ error: 'Syllabus not found.' }, 404)
    const { error } = await educator.admin.from('syllabi').delete().eq('id', syllabus.id).eq('owner_id', educator.id)
    return error ? educatorJson({ error: 'The syllabus could not be deleted.' }, 503) : educatorJson({ ok: true })
  }
  if (chapterId && UUID_PATTERN.test(chapterId)) {
    const { data: chapter } = await educator.admin.from('syllabus_chapters').select('id,syllabus_id').eq('id', chapterId).maybeSingle()
    if (!chapter) return educatorJson({ error: 'Chapter not found.' }, 404)
    const syllabus = await ownedSyllabus(educator.admin, chapter.syllabus_id as string, educator.id)
    if (!syllabus) return educatorJson({ error: 'Chapter not found.' }, 404)
    const { error } = await educator.admin.from('syllabus_chapters').delete().eq('id', chapterId).eq('syllabus_id', syllabus.id)
    if (error) return educatorJson({ error: 'The chapter could not be deleted.' }, 503)
    await educator.admin.from('syllabi').update({ updated_at: new Date().toISOString() }).eq('id', syllabus.id).eq('owner_id', educator.id)
    return educatorJson({ ok: true })
  }
  return educatorJson({ error: 'Choose a syllabus or chapter to delete.' }, 400)
}
