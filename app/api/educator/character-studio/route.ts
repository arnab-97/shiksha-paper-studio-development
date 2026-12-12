import { z } from 'zod'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

export const runtime = 'nodejs'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const updateSchema = z.strictObject({
  studentId: z.string().regex(UUID_PATTERN),
  feature: z.enum(['sketching', 'colouring']),
  enabled: z.boolean(),
})
const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }

function reply(body: unknown, status = 200) {
  return Response.json(body, { status, headers })
}

function mutationAllowed(request: Request) {
  const site = request.headers.get('sec-fetch-site')
  return (!site || site === 'same-origin' || site === 'none')
    && request.headers.get('content-type')?.split(';')[0]?.trim() === 'application/json'
}

async function signedInEducator() {
  const supabase = await createClient()
  const { data: { user }, error } = await supabase.auth.getUser()
  return { supabase, user: error ? null : user }
}

export async function GET() {
  try {
    const { supabase, user } = await signedInEducator()
    if (!user) return reply({ error: 'Sign in to view student activity.' }, 401)

    const { data: students, error: studentsError } = await supabase.from('students')
      .select('id,full_name,student_id,class_level,section,is_active')
      .eq('owner_id', user.id)
      .order('class_level').order('section').order('full_name').limit(500)
    if (studentsError) throw studentsError
    const studentIds = (students ?? []).map(student => student.id)
    if (!studentIds.length) return reply({ students: [], activities: [], characters: [] })

    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date())
    const usageDay = `${parts.find(part => part.type === 'year')?.value}-${parts.find(part => part.type === 'month')?.value}-${parts.find(part => part.type === 'day')?.value}`
    const admin = createAdminClient()
    const [settingsResult, activityResult, characterResult, usageResult] = await Promise.all([
      admin.from('student_character_studio_settings').select('student_id,sketching_enabled,colouring_enabled').in('student_id', studentIds),
      admin.from('student_character_activity').select('student_id,character_id,character_title,activity_type,occurred_at').in('student_id', studentIds).order('occurred_at', { ascending: false }).limit(150),
      admin.from('student_characters').select('student_id,id,title,created_at,updated_at').in('student_id', studentIds).order('updated_at', { ascending: false }).limit(200),
      admin.from('student_image_daily_usage').select('student_id,images').eq('usage_day', usageDay).in('student_id', studentIds),
    ])
    if (settingsResult.error || activityResult.error || characterResult.error || usageResult.error) throw new Error('Character Studio data could not load.')
    const settings = new Map((settingsResult.data ?? []).map(row => [row.student_id, row]))
    const usage = new Map((usageResult.data ?? []).map(row => [row.student_id, row.images]))

    return reply({
      students: (students ?? []).map(student => ({
        ...student,
        sketching_enabled: settings.get(student.id)?.sketching_enabled ?? true,
        colouring_enabled: settings.get(student.id)?.colouring_enabled ?? true,
        images_used_today: usage.get(student.id) ?? 0,
      })),
      activities: activityResult.data ?? [],
      characters: characterResult.data ?? [],
    })
  } catch {
    return reply({ error: 'Character Studio details could not load.' }, 500)
  }
}

export async function PATCH(request: Request) {
  try {
    if (!mutationAllowed(request)) return reply({ error: 'This request is not allowed.' }, 403)
    const contentLength = Number(request.headers.get('content-length') ?? 0)
    if (contentLength > 2048) return reply({ error: 'The feature setting could not be read.' }, 400)
    const rawBody = await request.text()
    if (rawBody.length > 2048) return reply({ error: 'The feature setting could not be read.' }, 400)
    let body: unknown
    try { body = JSON.parse(rawBody) } catch { return reply({ error: 'The feature setting could not be read.' }, 400) }
    const parsed = updateSchema.safeParse(body)
    if (!parsed.success) return reply({ error: 'Choose a valid student and Character Studio feature.' }, 400)

    const { supabase, user } = await signedInEducator()
    if (!user) return reply({ error: 'Sign in to manage student features.' }, 401)
    const { studentId, feature, enabled } = parsed.data
    const { data: student, error: studentError } = await supabase.from('students')
      .select('id').eq('id', studentId).eq('owner_id', user.id).maybeSingle()
    if (studentError) throw studentError
    if (!student) return reply({ error: 'Student not found in your roster.' }, 404)

    const { data, error } = await createAdminClient().rpc('set_student_character_feature', {
      p_student: studentId,
      p_owner: user.id,
      p_feature: feature,
      p_enabled: enabled,
      p_updated_by: user.id,
    })
    if (error) {
      if (error.code === '42501') return reply({ error: 'You do not have permission to change this setting.' }, 403)
      throw error
    }
    if (!data) return reply({ error: 'Student not found in your roster.' }, 404)
    return reply({ updated: true, studentId, feature, enabled })
  } catch {
    return reply({ error: 'This feature setting could not be saved. Please try again.' }, 500)
  }
}
