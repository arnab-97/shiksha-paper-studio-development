import { characterIdPattern, getActiveCharacterStudent } from '@/lib/student-characters'
import { createAdminClient } from '@/lib/supabase/admin'

const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin' }

export async function GET(request: Request, context: RouteContext<'/api/student/characters/[id]'>) {
  try {
    const student = await getActiveCharacterStudent()
    if (!student) return new Response(null, { status: 401, headers })
    const { id } = await context.params
    if (!characterIdPattern.test(id)) return new Response(null, { status: 404, headers })
    const query = () => createAdminClient().from('student_characters').select('sketch_png,colour_png').eq('student_id', student.id).eq('id', id).maybeSingle()
    const { data, error } = await query()
    if (error) throw error
    const original = new URL(request.url).searchParams.get('variant') === 'sketch'
    const encoded = original ? data?.sketch_png : data?.colour_png ?? data?.sketch_png
    if (typeof encoded !== 'string' || !encoded.startsWith('\\x')) return new Response(null, { status: 404, headers })
    return new Response(new Uint8Array(Buffer.from(encoded.slice(2), 'hex')), { headers: { ...headers, 'Content-Type': 'image/png' } })
  } catch {
    return new Response(null, { status: 500, headers })
  }
}
