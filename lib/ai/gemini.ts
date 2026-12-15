const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta'

export const GEMINI_CHAT_MODEL = process.env.GEMINI_CHAT_MODEL || 'gemini-3.5-flash-lite'

export type GeminiPart = { text: string } | { inlineData: { mimeType: string; data: string } }
export type GeminiTurn = { role: 'user' | 'model'; parts: GeminiPart[] }

export class GeminiRequestError extends Error {
  status: number
  constructor(message: string, status: number, readonly unusable = false) {
    super(message)
    this.name = 'GeminiRequestError'
    this.status = status
  }
}

export async function verifyGeminiKey(apiKey: string) {
  const response = await fetch(`${GEMINI_API_BASE}/models?pageSize=1`, {
    headers: { 'x-goog-api-key': apiKey },
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
  })
  if (response.ok) return
  if (response.status === 429) throw new GeminiRequestError('Gemini free-tier limit reached for this key. Try again in a few minutes.', 429)
  if (response.status === 400 || response.status === 403) throw new GeminiRequestError('Google rejected this Gemini API key. Check that it is correct and enabled for the Gemini API.', 400)
  throw new GeminiRequestError('Could not reach Gemini to verify this key. Please try again.', 502)
}

export async function generateGeminiReply({ apiKey, systemInstruction, turns, options }: { apiKey: string; systemInstruction: string; turns: GeminiTurn[]; options?: { json?: boolean; maxOutputTokens?: number; timeoutMs?: number; temperature?: number } }) {
  const response = await fetch(`${GEMINI_API_BASE}/models/${GEMINI_CHAT_MODEL}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents: turns,
      generationConfig: { maxOutputTokens: Math.min(options?.maxOutputTokens ?? 700, 6500), temperature: options?.temperature ?? 0.7, ...(options?.json ? { responseMimeType: 'application/json' } : {}) },
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(Math.min(options?.timeoutMs ?? 60_000, 60_000)),
  })
  if (!response.ok) {
    if (response.status === 429) throw new GeminiRequestError('Gemini free-tier limit reached for this key. Try again in a few minutes.', 429)
    throw new GeminiRequestError('Gemini could not complete the request.', response.status)
  }
  const result = (await response.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> }
  const text = result.candidates?.[0]?.content?.parts?.map(part => part.text ?? '').join('').trim() ?? ''
  if (!text) throw new GeminiRequestError('Gemini returned an empty reply.', 502, true)
  return text
}
