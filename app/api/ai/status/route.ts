import { generateText } from 'ai'
import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { GEMINI_CHAT_MODEL, GeminiRequestError, generateGeminiReply } from '@/lib/ai/gemini'
import { getTeacherGeminiKey } from '@/lib/ai/teacher-keys'
import { checkNvidiaProvider } from '@/lib/ai/nvidia'
import { teachingModel } from '@/lib/teaching-material'

export const maxDuration = 35

async function checkGateway() {
  try {
    const result = await generateText({ model: teachingModel, prompt: 'Reply with the word READY.', maxOutputTokens: 8, maxRetries: 0, abortSignal: AbortSignal.timeout(10_000) })
    return { configured: true, connected: Boolean(result.text.trim()), model: teachingModel, error: result.text.trim() ? undefined : 'The model returned an empty test response.' }
  } catch {
    return { configured: true, connected: false, model: teachingModel, error: 'The AI Gateway test request did not complete.' }
  }
}

async function checkGemini(apiKey: string | null) {
  if (!apiKey) return { configured: false, connected: false, model: GEMINI_CHAT_MODEL, error: 'No Gemini key is configured for this connection.' }
  try {
    const text = await generateGeminiReply({
      apiKey,
      systemInstruction: 'Reply with exactly the word READY.',
      turns: [{ role: 'user', parts: [{ text: 'Run the connection test.' }] }],
      options: { model: GEMINI_CHAT_MODEL, maxOutputTokens: 8, temperature: 0, timeoutMs: 10_000 },
    })
    return { configured: true, connected: Boolean(text.trim()), model: GEMINI_CHAT_MODEL, error: text.trim() ? undefined : 'Gemini returned an empty test response.' }
  } catch (error) {
    const reason = error instanceof GeminiRequestError ? `Gemini returned HTTP ${error.status} during the test.` : 'Gemini did not complete a test generation.'
    return { configured: true, connected: false, model: GEMINI_CHAT_MODEL, error: reason }
  }
}

export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sign in required.' }, { status: 401, headers: { 'Cache-Control': 'no-store' } })

  const admin = createAdminClient()
  let savedTeacherKey: string | null = null
  let savedTeacherKeyError: string | undefined
  try { savedTeacherKey = await getTeacherGeminiKey(admin, user.id) }
  catch { savedTeacherKeyError = 'The saved Study Buddy key could not be decrypted.' }

  const [gateway, nvidia, geminiFallback, geminiStudyBuddy] = await Promise.all([
    checkGateway(),
    checkNvidiaProvider(),
    checkGemini(process.env.GCP_API_KEY ?? null),
    checkGemini(savedTeacherKey),
  ])
  if (savedTeacherKeyError) Object.assign(geminiStudyBuddy, { configured: true, connected: false, error: savedTeacherKeyError })

  return NextResponse.json({
    checkedAt: new Date().toISOString(),
    providers: { gateway, nvidia, geminiFallback, geminiStudyBuddy },
  }, { headers: { 'Cache-Control': 'private, no-store' } })
}
