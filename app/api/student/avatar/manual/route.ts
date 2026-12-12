import { createCanvas, loadImage } from '@napi-rs/canvas'
import { z } from 'zod'
import { createManualAvatar } from '@/lib/student-avatar-renderer'
import { avatarChoices, type ManualAvatarSettings } from '@/lib/student-avatar-options'
import { DAILY_IMAGE_LIMIT, getActiveCharacterStudent } from '@/lib/student-characters'
import { createAdminClient } from '@/lib/supabase/admin'

export const runtime = 'nodejs'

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

function enumValues<const T extends readonly { value: string }[]>(choices: T) {
  return choices.map(choice => choice.value) as [T[number]['value'], ...T[number]['value'][]]
}

const inputSchema = z.strictObject({
  seed: z.string().trim().min(1).max(32).regex(/^[^\p{Cc}<>]+$/u),
  hairStyle: z.enum(enumValues(avatarChoices.hairStyle)),
  hairColor: z.enum(enumValues(avatarChoices.hairColor)),
  skinTone: z.enum(enumValues(avatarChoices.skinTone)),
  eyes: z.enum(enumValues(avatarChoices.eyes)),
  eyebrows: z.enum(enumValues(avatarChoices.eyebrows)),
  expression: z.enum(enumValues(avatarChoices.expression)),
  accessory: z.enum(enumValues(avatarChoices.accessory)),
  facialHair: z.enum(enumValues(avatarChoices.facialHair)),
  outfit: z.enum(enumValues(avatarChoices.outfit)),
  outfitDetail: z.enum(enumValues(avatarChoices.outfitDetail)),
  outfitColor: z.enum(enumValues(avatarChoices.outfitColor)),
  backgroundColor: z.enum(enumValues(avatarChoices.backgroundColor)),
})

export async function POST(request: Request) {
  try {
    const student = await getActiveCharacterStudent()
    if (!student) return reply({ error: 'Sign in to your student account to create an avatar.' }, 401)
    if (!mutationAllowed(request)) return reply({ error: 'This request is not allowed.' }, 403)

    const parsed = inputSchema.safeParse(await readBoundedJson(request))
    if (!parsed.success) return reply({ error: 'Check your avatar choices and try saving again.' }, 400)

    const settings = parsed.data as ManualAvatarSettings
    let avatarPng: Buffer
    try {
      const svg = createManualAvatar(settings).toString()
      const source = await loadImage(Buffer.from(svg, 'utf8'))
      if (source.width < 64 || source.height < 64 || source.width > 4096 || source.height > 4096) {
        return reply({ error: 'Your avatar could not be created. Please try again.' }, 400)
      }
      const canvas = createCanvas(512, 512)
      const context = canvas.getContext('2d')
      context.drawImage(source, 0, 0, 512, 512)
      avatarPng = Buffer.from(await canvas.encode('png'))
      if (avatarPng.length < 33 || avatarPng.length > 800_000) {
        return reply({ error: 'Your avatar could not be created. Please try again.' }, 400)
      }
    } catch {
      return reply({ error: 'Your avatar could not be created. Please try again.' }, 400)
    }

    const { data: used, error } = await createAdminClient().rpc('save_student_avatar', {
      p_student: student.id,
      p_png: `\\x${avatarPng.toString('hex')}`,
    })
    if (error?.code === 'CH001') return reply({ error: 'Sign in again to continue.' }, 401)
    if (error?.code === 'CH002') return reply({ error: `You have used all ${DAILY_IMAGE_LIMIT} image creations for today.` }, 429)
    if (error) throw error

    const { data: savedAvatar, error: savedAvatarError } = await createAdminClient().from('student_avatars')
      .select('updated_at').eq('student_id', student.id).maybeSingle()
    if (savedAvatarError) throw savedAvatarError
    return reply({ used, updatedAt: savedAvatar?.updated_at ?? new Date().toISOString() })
  } catch {
    return reply({ error: 'Your avatar could not be saved. Please try again.' }, 500)
  }
}
