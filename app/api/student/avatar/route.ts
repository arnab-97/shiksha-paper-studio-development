import { z } from 'zod'
import { avatarFromDescription, CharacterSketchError } from '@/lib/character-sketch'
import { DAILY_IMAGE_LIMIT, dailyImageUsage, getActiveCharacterStudent, getStudentAvatarGender } from '@/lib/student-characters'
import { avatarGenderChoices } from '@/lib/student-avatar-options'
import { createAdminClient } from '@/lib/supabase/admin'

export const runtime = 'nodejs'
export const maxDuration = 60

const inputSchema = z.strictObject({
  description: z.string().trim().min(3).max(220).regex(/^[^\p{Cc}]+$/u),
  style: z.enum(['storybook', 'cartoon', 'fantasy']),
  consented: z.literal(true),
})
const headers = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Resource-Policy': 'same-origin',
}

function reply(body: unknown, status = 200) {
  return Response.json(body, { status, headers })
}

function mutationAllowed(request: Request) {
  const site = request.headers.get('sec-fetch-site')
  return (!site || site === 'same-origin' || site === 'none')
    && request.headers.get('content-type')?.split(';')[0]?.trim() === 'application/json'
}

async function readBoundedJson(request: Request): Promise<unknown> {
  if (!request.body || Number(request.headers.get('content-length') ?? 0) > 4096) return null
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let length = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      length += value.byteLength
      if (length > 4096) {
        await reader.cancel()
        return null
      }
      chunks.push(value)
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown
  } catch {
    return null
  } finally {
    reader.releaseLock()
  }
}

export async function GET(request: Request) {
  try {
    const student = await getActiveCharacterStudent()
    if (!student) return new Response(null, { status: 401, headers })
    const { data, error } = await createAdminClient().from('student_avatars').select('avatar_png')
      .eq('student_id', student.id).maybeSingle()
    if (error) throw error
    if (typeof data?.avatar_png !== 'string' || !data.avatar_png.startsWith('\\x')) {
      return new Response(null, { status: 404, headers })
    }
    const download = new URL(request.url).searchParams.get('download') === '1'
    const image = Buffer.from(data.avatar_png.slice(2), 'hex')
    return new Response(new Uint8Array(image), {
      headers: {
        ...headers,
        'Content-Type': 'image/png',
        'Content-Length': String(image.length),
        ...(download ? { 'Content-Disposition': 'attachment; filename="student-avatar.png"' } : {}),
      },
    })
  } catch {
    return new Response(null, { status: 500, headers })
  }
}

export async function DELETE(request: Request) {
  try {
    const student = await getActiveCharacterStudent()
    if (!student) return reply({ error: 'Sign in to your student account to remove your avatar.' }, 401)
    if (!mutationAllowed(request)) return reply({ error: 'This request is not allowed.' }, 403)
    const { data, error } = await createAdminClient().from('student_avatars').delete()
      .eq('student_id', student.id).select('student_id')
    if (error) throw error
    return reply({ deleted: (data?.length ?? 0) > 0 })
  } catch {
    return reply({ error: 'Your saved avatar could not be removed. Please try again.' }, 500)
  }
}

const preferenceSchema = z.strictObject({ gender: z.enum(avatarGenderChoices.map(choice => choice.value)) })

export async function PATCH(request: Request) {
  try {
    const student = await getActiveCharacterStudent()
    if (!student) return reply({ error: 'Sign in to change your avatar preference.' }, 401)
    if (!mutationAllowed(request)) return reply({ error: 'This request is not allowed.' }, 403)
    const parsed = preferenceSchema.safeParse(await readBoundedJson(request))
    if (!parsed.success) return reply({ error: 'Choose a valid avatar gender preference.' }, 400)

    const { gender } = parsed.data
    const { error } = await createAdminClient().from('student_avatar_preferences')
      .upsert({ student_id: student.id, gender }, { onConflict: 'student_id' })
    if (error) throw error
    return reply({ gender })
  } catch {
    return reply({ error: 'Your avatar preference could not be saved. Please try again.' }, 500)
  }
}

export async function POST(request: Request) {
  try {
    const student = await getActiveCharacterStudent()
    if (!student) return reply({ error: 'Sign in to your student account to create an avatar.' }, 401)
    if (!mutationAllowed(request)) return reply({ error: 'This request is not allowed.' }, 403)
    const parsed = inputSchema.safeParse(await readBoundedJson(request))
    if (!parsed.success) return reply({ error: 'Add a short avatar idea and accept the privacy note to continue.' }, 400)

    const { data: usage, error: usageError } = await dailyImageUsage(student.id)
    if (usageError) throw usageError
    if ((usage?.images ?? 0) >= DAILY_IMAGE_LIMIT) {
      return reply({ error: `You have used all ${DAILY_IMAGE_LIMIT} AI image generations for today.` }, 429)
    }

    const gender = await getStudentAvatarGender(student.id).catch(() => null)
    if (gender === null) return reply({ error: 'Your avatar preference could not be loaded. Please try again.' }, 503)

    let avatar: Buffer
    try {
      avatar = await avatarFromDescription(parsed.data.description, parsed.data.style, gender)
    } catch (cause) {
      if (cause instanceof CharacterSketchError && cause.code === 'daily_limit') {
        return reply({ error: 'The image provider has reached its daily limit. Please try again later.' }, 429)
      }
      if (cause instanceof CharacterSketchError && cause.code === 'not_configured') {
        return reply({ error: 'Avatar generation is not connected yet. Please ask your school to check its setup.' }, 503)
      }
      if (cause instanceof CharacterSketchError && cause.code === 'credentials') {
        return reply({ error: 'Avatar generation is temporarily unavailable. Please ask your school to check its setup.' }, 503)
      }
      return reply({ error: 'Your avatar could not be generated right now. Please try again shortly.' }, 503)
    }

    const { data: used, error } = await createAdminClient().rpc('save_student_avatar', {
      p_student: student.id,
      p_png: `\\x${avatar.toString('hex')}`,
    })
    if (error?.code === 'CH001') return reply({ error: 'Sign in again to continue.' }, 401)
    if (error?.code === 'CH002') return reply({ error: `You have used all ${DAILY_IMAGE_LIMIT} AI image generations for today.` }, 429)
    if (error) throw error

    const { data: savedAvatar, error: savedAvatarError } = await createAdminClient().from('student_avatars')
      .select('updated_at').eq('student_id', student.id).maybeSingle()
    if (savedAvatarError) throw savedAvatarError
    return reply({ used, updatedAt: savedAvatar?.updated_at ?? new Date().toISOString() })
  } catch {
    return reply({ error: 'Your avatar could not be saved. Please try again.' }, 500)
  }
}
