import 'server-only'

import { cache } from 'react'
import { createAdminClient } from '@/lib/supabase/admin'
import { getStudentSession } from '@/lib/student-session'

export const DAILY_IMAGE_LIMIT = 10
export const GALLERY_SIZE = 9
export const characterIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type Character = { id: string; title: string; updated_at: string }

export const getActiveCharacterStudent = cache(async () => {
  const session = await getStudentSession()
  if (!session) return null
  const { data, error } = await createAdminClient().from('students')
    .select('id,full_name,student_id,class_level,section,is_active').eq('id', session.studentId).maybeSingle()
  if (error) throw new Error('Student account could not be verified.')
  return data?.is_active ? data : null
})

export function characterQuery(studentId: string) {
  return createAdminClient().from('student_characters').select('id,title,updated_at').eq('student_id', studentId)
}

export async function listCharacters(studentId: string, page: number) {
  const start = (page - 1) * GALLERY_SIZE
  return characterQuery(studentId).order('updated_at', { ascending: false }).order('id').range(start, start + GALLERY_SIZE)
}

export async function countCharacters(studentId: string) {
  const { count, error } = await createAdminClient().from('student_characters')
    .select('id', { count: 'exact', head: true }).eq('student_id', studentId)
  if (error) throw new Error('Character count could not be loaded.')
  return count ?? 0
}

export async function latestCharacter(studentId: string): Promise<Character | null> {
  const { data } = await characterQuery(studentId).order('updated_at', { ascending: false }).order('id').limit(1).maybeSingle()
  return data
}

export function currentStudentDay() {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date())
  return `${parts.find(part => part.type === 'year')?.value}-${parts.find(part => part.type === 'month')?.value}-${parts.find(part => part.type === 'day')?.value}`
}

export async function dailyImageUsage(studentId: string) {
  return createAdminClient().from('student_image_daily_usage').select('images')
    .eq('student_id', studentId).eq('usage_day', currentStudentDay()).maybeSingle()
}

export async function getStudentAvatarUpdatedAt(studentId: string) {
  const { data, error } = await createAdminClient().from('student_avatars').select('updated_at')
    .eq('student_id', studentId).maybeSingle()
  if (error) throw new Error('Student avatar could not be loaded.')
  return data?.updated_at ?? null
}

export async function getCurrentStudentAvatarUpdatedAt() {
  const session = await getStudentSession()
  if (!session) return null
  try {
    return await getStudentAvatarUpdatedAt(session.studentId)
  } catch {
    return null
  }
}

export async function getCharacterStudioAccess(studentId: string) {
  const { data, error } = await createAdminClient().from('student_character_studio_settings')
    .select('sketching_enabled,colouring_enabled').eq('student_id', studentId).maybeSingle()
  if (error) throw new Error('Character Studio access settings could not be checked.')
  return {
    sketching_enabled: data?.sketching_enabled ?? true,
    colouring_enabled: data?.colouring_enabled ?? true,
  }
}
