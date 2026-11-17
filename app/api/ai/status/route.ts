import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { MODEL_IDS, nvidiaRequest } from '@/lib/ai/nvidia'

export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 })
  if (!process.env.NVIDIA_API_KEY) {
    const geminiReady = Boolean(process.env.GCP_API_KEY)
    return NextResponse.json({ configured: geminiReady, connected: geminiReady, provider: geminiReady ? 'Gemini fallback' : undefined, fallback: geminiReady, models: MODEL_IDS, error: geminiReady ? 'NVIDIA is not configured; Gemini fallback is ready.' : undefined })
  }

  try {
    const result = await nvidiaRequest<{ data?: Array<{ id?: string }> }>('/models')
    const available = new Set((result.data ?? []).map(model => model.id).filter(Boolean))
    return NextResponse.json({
      configured: true,
      connected: true,
      models: MODEL_IDS,
      availability: {
        generation: available.has(MODEL_IDS.generation),
        parser: available.has(MODEL_IDS.parser),
        fast: available.has(MODEL_IDS.fast),
      },
    })
  } catch {
    const geminiReady = Boolean(process.env.GCP_API_KEY)
    return NextResponse.json({ configured: true, connected: geminiReady, provider: geminiReady ? 'Gemini fallback' : 'NVIDIA', fallback: geminiReady, models: MODEL_IDS, error: geminiReady ? 'NVIDIA could not be reached; generation can fall back to Gemini.' : 'NVIDIA could not be reached and no Gemini fallback key is configured.' }, { status: geminiReady ? 200 : 502 })
  }
}
