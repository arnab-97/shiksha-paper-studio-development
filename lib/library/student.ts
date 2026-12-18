import 'server-only'

import { cache } from 'react'
import { getStudentSession } from '@/lib/student-session'
import { createAdminClient } from '@/lib/supabase/admin'
import { canRead, type Catalog } from './catalog-core'

export async function getLibraryStudent() {
  const session = await getStudentSession()
  if (!session) return null
  const admin = createAdminClient()
  const { data, error } = await admin.from('students').select('id,full_name,class_level')
    .eq('id', session.studentId).eq('is_active', true).maybeSingle()
  if (error) throw new Error('Could not verify the student account.')
  if (!data || !Number.isInteger(data.class_level) || data.class_level < 1 || data.class_level > 12) return null
  return { admin, id: session.studentId, name: data.full_name as string, studentClass: data.class_level as number }
}

export const getPageStudent = cache(getLibraryStudent)

export async function getBookmarkOrder(student: NonNullable<Awaited<ReturnType<typeof getLibraryStudent>>>, catalog: Catalog) {
  const order = new Map<string, number>()
  const batchSize = 500
  for (let offset = 0; ; offset += batchSize) {
    const { data, error } = await student.admin.from('student_library_bookmarks').select('work_id')
      .eq('student_id', student.id).order('created_at', { ascending: false }).order('work_id').range(offset, offset + batchSize - 1)
    if (error) return null
    for (const row of data) {
      const work = catalog.byId.get(row.work_id)
      if (work && canRead(work, student.studentClass) && !order.has(work.id)) order.set(work.id, order.size)
    }
    if (data.length < batchSize) return order
  }
}

export async function isBookmarked(student: NonNullable<Awaited<ReturnType<typeof getLibraryStudent>>>, ids: string[]) {
  const { data, error } = await student.admin.from('student_library_bookmarks').select('work_id')
    .eq('student_id', student.id).in('work_id', ids).limit(1)
  return error ? null : data.length > 0
}
