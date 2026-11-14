import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { MODEL_IDS, nvidiaRequest } from '@/lib/ai/nvidia'

export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 })
  if (!process.env.NVIDIA_API_KEY) return NextResponse.json({ configured: false, models: MODEL_IDS })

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
    return NextResponse.json({ configured: true, connected: false, models: MODEL_IDS, error: 'NVIDIA could not be reached. Check the API key and model access.' }, { status: 502 })
  }
}
