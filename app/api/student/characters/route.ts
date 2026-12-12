import { z } from 'zod'
import { CharacterSketchError, normalizeCharacterPng, sketchFromDescription } from '@/lib/character-sketch'
import { characterIdPattern, characterQuery, dailyImageUsage, getActiveCharacterStudent, getCharacterStudioAccess, DAILY_IMAGE_LIMIT, GALLERY_SIZE } from '@/lib/student-characters'
import { createAdminClient } from '@/lib/supabase/admin'

export const runtime = 'nodejs'
export const maxDuration = 60

const id = z.string().regex(characterIdPattern)
const title = z.string().trim().min(1).max(60).regex(/^[^\p{Cc}]+$/u)
const png = z.string().min(44).max(1_066_668)
const createInput = z.discriminatedUnion('mode', [
  z.strictObject({ mode: z.literal('description'), id, title, description: z.string().trim().min(3).max(240), style: z.enum(['storybook', 'cartoon', 'fantasy']).default('storybook') }),
  z.strictObject({ mode: z.literal('drawing'), id, title, png }),
])
const colourInput = z.strictObject({ id, png })
const deleteInput = z.strictObject({
  ids: z.array(id).min(1).max(GALLERY_SIZE).refine(ids => new Set(ids).size === ids.length),
})
const headers = { 'Cache-Control': 'private, no-store' }
const MAX_BODY = 1_074_000

function response(message: string, status: number) {
  return Response.json({ error: message }, { status, headers })
}

async function boundedJson(request: Request, maxBytes = MAX_BODY) {
  if (!request.body || Number(request.headers.get('content-length')) > maxBytes) return null
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let count = 0
  try {
    while (true) {
      const result = await reader.read()
      if (result.done) break
      count += result.value.length
      if (count > maxBytes) { await reader.cancel(); return null }
      chunks.push(result.value)
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown
  } catch {
    return null
  } finally {
    reader.releaseLock()
  }
}

function mutationAllowed(request: Request) {
  const site = request.headers.get('sec-fetch-site')
  return (!site || site === 'same-origin' || site === 'none')
    && request.headers.get('content-type')?.split(';')[0]?.trim() === 'application/json'
}

export async function POST(request: Request) {
  try {
    const student = await getActiveCharacterStudent()
    if (!student) return response('Sign in to your student account to create a sketch.', 401)
    if (!mutationAllowed(request)) return response('This request is not allowed.', 403)
    const parsed = createInput.safeParse(await boundedJson(request))
    if (!parsed.success) return response('Add a name and a short description or a valid drawing.', 400)
    const input = parsed.data
    const studioAccess = await getCharacterStudioAccess(student.id)
    if (!studioAccess.sketching_enabled) return response('Your educator has paused sketch creation.', 403)
    const [{ data: existing, error: existingError }, { data: usage, error: usageError }] = await Promise.all([
      characterQuery(student.id).eq('id', input.id).maybeSingle(),
      dailyImageUsage(student.id),
    ])
    if (existingError || usageError) throw new Error('Character allowance could not be checked.')
    if (existing) return Response.json({ id: input.id, used: usage?.images ?? 0 }, { headers })
    if ((usage?.images ?? 0) >= DAILY_IMAGE_LIMIT) {
      return response(`You have used all ${DAILY_IMAGE_LIMIT} image creations for today. You can still colour your saved sketches.`, 429)
    }
    let sketch: Buffer | null
    if (input.mode === 'description') {
      try {
        sketch = await sketchFromDescription(input.title, input.description, input.style)
      } catch (cause) {
        if (cause instanceof CharacterSketchError && cause.code === 'daily_limit') {
          return response('The free image-generation limit has been reached for today. Try again after the daily reset.', 429)
        }
        if (cause instanceof CharacterSketchError && cause.code === 'not_configured') {
          return response('AI character drawing is not set up yet. You can still upload your own drawing.', 503)
        }
        if (cause instanceof CharacterSketchError && cause.code === 'credentials') {
          return response('AI character drawing is temporarily unavailable. Please ask your school to check its setup.', 503)
        }
        return response('The AI could not make your character just now. Please try again shortly.', 503)
      }
    } else {
      sketch = await normalizeCharacterPng(input.png)
    }
    if (!sketch) return response('This drawing could not be opened. Try another PNG or JPEG.', 400)
    const { data, error } = await createAdminClient().rpc('create_student_character', {
      p_student: student.id, p_id: input.id, p_title: input.title, p_sketch: `\\x${sketch.toString('hex')}`,
    })
    if (error?.code === 'CH002') return response(`You have used all ${DAILY_IMAGE_LIMIT} image creations for today. You can still colour your saved sketches.`, 429)
    if (error?.code === 'CH001') return response('Sign in again to continue.', 401)
    if (error?.code === 'CH003') return response('Your educator has paused sketch creation.', 403)
    if (error) throw error
    return Response.json({ id: input.id, used: data }, { headers })
  } catch {
    return response('Your sketch could not be saved. Please try again.', 500)
  }
}

export async function PATCH(request: Request) {
  try {
    const student = await getActiveCharacterStudent()
    if (!student) return response('Sign in to your student account to save your colours.', 401)
    if (!mutationAllowed(request)) return response('This request is not allowed.', 403)
    const parsed = colourInput.safeParse(await boundedJson(request))
    if (!parsed.success) return response('This colouring could not be opened.', 400)
    const { id, png } = parsed.data
    const studioAccess = await getCharacterStudioAccess(student.id)
    if (!studioAccess.colouring_enabled) return response('Your educator has paused colouring.', 403)
    const colour = await normalizeCharacterPng(png)
    if (!colour) return response('This colouring could not be opened.', 400)
    const { data, error } = await createAdminClient().rpc('colour_student_character', {
      p_student: student.id, p_id: id, p_colour: `\\x${colour.toString('hex')}`,
    })
    if (error?.code === 'CH001') return response('Sign in again to continue.', 401)
    if (error?.code === 'CH003') return response('Your educator has paused colouring.', 403)
    if (error) throw error
    if (!data) return response('Sketch not found.', 404)
    return Response.json({ saved: true }, { headers })
  } catch {
    return response('Your colours could not be saved. Please try again.', 500)
  }
}

export async function DELETE(request: Request) {
  try {
    const student = await getActiveCharacterStudent()
    if (!student) return response('Sign in to your student account to remove saved sketches.', 401)
    if (!mutationAllowed(request)) return response('This request is not allowed.', 403)
    const parsed = deleteInput.safeParse(await boundedJson(request, 4096))
    if (!parsed.success) return response('Choose up to nine saved sketches to remove.', 400)

    const { data, error } = await createAdminClient().from('student_characters').delete()
      .eq('student_id', student.id).in('id', parsed.data.ids).select('id')
    if (error) throw error
    return Response.json({ deleted: data?.length ?? 0 }, { headers })
  } catch {
    return response('The selected sketches could not be removed. Please try again.', 500)
  }
}
