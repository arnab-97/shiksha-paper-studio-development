import 'server-only'

import { cache } from 'react'
import { createAdminClient } from '@/lib/supabase/admin'
import { getStudentSession } from '@/lib/student-session'
import { isAvatarGender, type AvatarGender } from '@/lib/student-avatar-options'

export const DAILY_IMAGE_LIMIT = 10

export const getActiveCharacterStudent = cache(async () => {
  const session = await getStudentSession()
  if (!session) return null
  const { data, error } = await createAdminClient().from('students')
    .select('id,full_name,student_id,class_level,section,is_active').eq('id', session.studentId).maybeSingle()
  if (error) throw new Error('Student account could not be verified.')
  return data?.is_active ? data : null
})

export function currentStudentDay() {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date())
  return `${parts.find(part => part.type === 'year')?.value}-${parts.find(part => part.type === 'month')?.value}-${parts.find(part => part.type === 'day')?.value}`
}

export async function dailyImageUsage(studentId: string) {
  return createAdminClient().from('student_image_daily_usage').select('images')
    .eq('student_id', studentId).eq('usage_day', currentStudentDay()).maybeSingle()
}

export async function getStudentAvatarGender(studentId: string): Promise<AvatarGender> {
  const { data, error } = await createAdminClient().from('student_avatar_preferences')
    .select('gender').eq('student_id', studentId).maybeSingle()
  if (error || (data && !isAvatarGender(data.gender))) throw new Error('Avatar preference could not be loaded.')
  return data?.gender ?? 'unspecified'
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
