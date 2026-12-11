import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const headers = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Resource-Policy': 'same-origin',
}

export async function GET(_request: Request, context: { params: Promise<{ studentId: string; characterId: string }> }) {
  try {
    const { studentId, characterId } = await context.params
    if (!UUID_PATTERN.test(studentId) || !UUID_PATTERN.test(characterId)) return new Response(null, { status: 404, headers })

    const supabase = await createClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) return new Response(null, { status: 401, headers })
    const { data: student, error: studentError } = await supabase.from('students')
      .select('id').eq('id', studentId).eq('owner_id', user.id).maybeSingle()
    if (studentError) throw studentError
    if (!student) return new Response(null, { status: 404, headers })

    const { data: character, error: characterError } = await createAdminClient().from('student_characters')
      .select('sketch_png,colour_png').eq('student_id', studentId).eq('id', characterId).maybeSingle()
    if (characterError) throw characterError
    const encoded = character?.colour_png ?? character?.sketch_png
    if (typeof encoded !== 'string' || !encoded.startsWith('\\x')) return new Response(null, { status: 404, headers })
    return new Response(new Uint8Array(Buffer.from(encoded.slice(2), 'hex')), {
      headers: { ...headers, 'Content-Type': 'image/png' },
    })
  } catch {
    return new Response(null, { status: 500, headers })
  }
}
