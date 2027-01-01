import 'server-only'
import { cache } from 'react'
import { z } from 'zod'
import { createAdminClient } from '@/lib/supabase/admin'
import { getStudentSession } from '@/lib/student-session'
import { genders, petIds, type Profile } from './types'

export const gateSchema = z.object({ active: z.boolean(), allowed: z.boolean(), sprintComplete: z.boolean(), checkedAt: z.string(), exams: z.array(z.object({ id: z.uuid(), title: z.string(), endsAt: z.string().nullable() })) })
export const playgroundConfigured = () => Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY))
export const demoPermitted = () => !playgroundConfigured() || process.env.NODE_ENV === 'development' || process.env.VERCEL_ENV === 'preview'

export const checkPlaygroundAccess = cache(async (userId: string) => {
  const { data, error } = await createAdminClient().rpc('playground_access', { p_user_id: userId })
  const result = gateSchema.safeParse(data)
  if (error || !result.success) throw new Error('Playground eligibility unavailable.')
  return result.data
})

export async function playgroundStudent() {
  const session = await getStudentSession()
  if (!session) return null
  const admin = createAdminClient()
  const { data, error } = await admin.from('students').select('id,owner_id,class_level,full_name').eq('id', session.studentId).eq('is_active', true).maybeSingle()
  if (error) throw new Error('Student account unavailable.')
  return data ? { id: String(data.id), ownerId: String(data.owner_id), classLevel: Number(data.class_level), name: String(data.full_name) } : null
}

export async function playgroundProfile(student: NonNullable<Awaited<ReturnType<typeof playgroundStudent>>>): Promise<Profile> {
  const admin = createAdminClient()
  const [avatar, buddy, progress] = await Promise.all([
    admin.from('student_avatar_preferences').select('gender').eq('student_id', student.id).maybeSingle(),
    admin.from('student_buddy_preferences').select('buddy').eq('student_id', student.id).maybeSingle(),
    admin.from('student_progress').select('xp').eq('student_id', student.id).eq('owner_id', student.ownerId).maybeSingle(),
  ])
  const pet = buddy.data?.buddy === 'puppy' ? 'dog' : buddy.data?.buddy
  return { userId: student.id, displayName: student.name, gender: z.enum(genders).catch('neutral').parse(avatar.data?.gender), level: Math.max(1, 1 + Math.floor((Number(progress.data?.xp) || 0) / 100)), petId: z.enum(petIds).nullable().catch(null).parse(pet) }
}
