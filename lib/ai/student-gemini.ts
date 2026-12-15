import 'server-only'
import type { createAdminClient } from '@/lib/supabase/admin'
import { getTeacherGeminiKey } from './teacher-keys'

export async function resolveStudentGeminiKey(admin: ReturnType<typeof createAdminClient>, teacherId: string) {
  const teacherKey = await getTeacherGeminiKey(admin, teacherId)
  return teacherKey ?? process.env.GCP_API_KEY ?? null
}
