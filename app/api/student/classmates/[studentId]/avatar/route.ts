import { classmateUuid } from '@/lib/student-classmates'
import { getStudentSession } from '@/lib/student-session'
import { createAdminClient } from '@/lib/supabase/admin'

const headers = { 'Cache-Control': 'private, no-store', 'Cross-Origin-Resource-Policy': 'same-origin', 'X-Content-Type-Options': 'nosniff' }

export async function GET(_request: Request, { params }: { params: Promise<{ studentId: string }> }) {
  const session = await getStudentSession()
  if (!session) return new Response(null, { status: 401, headers })
  const { studentId } = await params
  if (!classmateUuid.test(studentId)) return new Response(null, { status: 404, headers })
  const { data, error } = await createAdminClient().rpc('student_classmate_avatar', { p_viewer: session.studentId, p_peer: studentId })
  if (error) return new Response(null, { status: 503, headers })
  if (typeof data !== 'string' || !/^\\x[0-9a-f]+$/i.test(data)) return new Response(null, { status: 404, headers })
  return new Response(new Uint8Array(Buffer.from(data.slice(2), 'hex')), { headers: { ...headers, 'Content-Type': 'image/png' } })
}
