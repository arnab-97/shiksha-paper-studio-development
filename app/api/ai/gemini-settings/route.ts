import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { GeminiRequestError, verifyGeminiKey } from '@/lib/ai/gemini'
import { encryptSecret, keyHint } from '@/lib/ai/teacher-keys'

const saveSchema = z.object({ apiKey: z.string().trim().min(20).max(200) })

async function getSignedInTeacherId() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  return user?.id ?? null
}

export async function GET() {
  const teacherId = await getSignedInTeacherId()
  if (!teacherId) return NextResponse.json({ error: 'Sign in to manage AI settings.' }, { status: 401 })

  const admin = createAdminClient()
  const { data } = await admin.from('teacher_ai_settings').select('gemini_key_hint,updated_at').eq('owner_id', teacherId).maybeSingle()
  return NextResponse.json(
    { connected: Boolean(data), hint: data?.gemini_key_hint ?? null, updatedAt: data?.updated_at ?? null },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}

export async function PUT(request: Request) {
  const teacherId = await getSignedInTeacherId()
  if (!teacherId) return NextResponse.json({ error: 'Sign in to manage AI settings.' }, { status: 401 })

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 })
  }
  const parsed = saveSchema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: 'Paste your full Gemini API key.' }, { status: 400 })
  const apiKey = parsed.data.apiKey

  try {
    await verifyGeminiKey(apiKey)
  } catch (error) {
    const message = error instanceof GeminiRequestError ? error.message : 'Could not verify this key.'
    const status = error instanceof GeminiRequestError && error.status === 429 ? 429 : 400
    return NextResponse.json({ error: message }, { status })
  }

  const admin = createAdminClient()
  const { error } = await admin.from('teacher_ai_settings').upsert({
    owner_id: teacherId,
    gemini_key_ciphertext: encryptSecret(apiKey),
    gemini_key_hint: keyHint(apiKey),
    updated_at: new Date().toISOString(),
  })
  if (error) return NextResponse.json({ error: 'The key could not be saved. Please try again.' }, { status: 500 })

  return NextResponse.json({ connected: true, hint: keyHint(apiKey) })
}

export async function DELETE() {
  const teacherId = await getSignedInTeacherId()
  if (!teacherId) return NextResponse.json({ error: 'Sign in to manage AI settings.' }, { status: 401 })

  const admin = createAdminClient()
  const { error } = await admin.from('teacher_ai_settings').delete().eq('owner_id', teacherId)
  if (error) return NextResponse.json({ error: 'The key could not be removed. Please try again.' }, { status: 500 })

  return NextResponse.json({ connected: false, hint: null })
}
