'use server'

import { revalidatePath } from 'next/cache'
import { getActiveCharacterStudent } from '@/lib/student-characters'
import { createAdminClient } from '@/lib/supabase/admin'
import { studentProfileUsername } from '@/lib/student-profile-links'

type UsernameState = { message: string; saved: boolean; value: string | null }

export async function saveProfileUsername(_previous: UsernameState, form: FormData): Promise<UsernameState> {
  const student = await getActiveCharacterStudent()
  if (!student) return { message: 'Sign in again to update your username.', saved: false, value: null }
  const raw = form.get('username')
  const username = typeof raw === 'string' && raw.length <= 64 ? raw.trim().toLowerCase() : ''
  if (!studentProfileUsername.test(username)) return { message: 'Use 3–24 letters, numbers, underscores, or hyphens. Start with a letter or number.', saved: false, value: username }
  const { data, error } = await createAdminClient().rpc('student_set_profile_username', { p_student: student.id, p_username: username })
  if (error?.code === '23505') return { message: 'That username is taken. Try another.', saved: false, value: username }
  if (error || data !== username) return { message: 'Your username could not be saved. Try again.', saved: false, value: username }
  revalidatePath('/student/profile')
  return { message: 'Profile link saved.', saved: true, value: username }
}
