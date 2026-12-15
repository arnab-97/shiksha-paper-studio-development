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

type GeminiRequest = { apiKey: string; systemInstruction: string; turns: GeminiTurn[]; options?: { json?: boolean; maxOutputTokens?: number; timeoutMs?: number; temperature?: number; model?: string; minimalThinking?: boolean } }

export async function generateGeminiReply({ apiKey, systemInstruction, turns, options }: GeminiRequest) {
  const model = options?.model ?? GEMINI_CHAT_MODEL
  const minimalThinking = options?.minimalThinking && /^gemini-3[.-]/.test(model)
  const response = await fetch(`${GEMINI_API_BASE}/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents: turns,
      generationConfig: { maxOutputTokens: Math.min(options?.maxOutputTokens ?? 700, 6500), temperature: options?.temperature ?? 0.7, ...(options?.json ? { responseMimeType: 'application/json' } : {}), ...(minimalThinking ? { thinkingConfig: { thinkingLevel: 'minimal' } } : {}) },
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(Math.min(options?.timeoutMs ?? 60_000, 60_000)),
  })
  if (!response.ok) {
    if (response.status === 429) throw new GeminiRequestError('Gemini free-tier limit reached for this key. Try again in a few minutes.', 429)
    throw new GeminiRequestError('Gemini could not complete the request.', response.status)
  }
  const result = (await response.json()) as { promptFeedback?: { blockReason?: string }; candidates?: Array<{ finishReason?: string; content?: { parts?: Array<{ text?: string; thought?: boolean }> } }> }
  const candidate = result.candidates?.[0]
  if (result.promptFeedback?.blockReason || ['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII', 'IMAGE_SAFETY', 'MODEL_ARMOR'].includes(candidate?.finishReason ?? '')) {
    throw new GeminiRequestError('Gemini declined this content.', 422)
  }
  const text = candidate?.content?.parts?.filter(part => !part.thought).map(part => part.text ?? '').join('').trim() ?? ''
  if (!text || (options?.json && candidate?.finishReason === 'MAX_TOKENS')) throw new GeminiRequestError('Gemini returned an incomplete reply.', 502, true)
  return text
}

const storyModels = [...new Set([GEMINI_CHAT_MODEL, 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'])]

export async function generateGeminiStructuredReply<T>(request: GeminiRequest, validate: (value: unknown) => T | undefined): Promise<T> {
  const deadline = Date.now() + 22_000
  const failures: number[] = []
  for (const [index, model] of storyModels.entries()) {
    const remaining = deadline - Date.now()
    if (remaining <= 0) break
    try {
      const raw = await generateGeminiReply({ ...request, options: { ...request.options, model, json: true, minimalThinking: true, timeoutMs: Math.floor(remaining / (storyModels.length - index)) } })
      const value = validate(JSON.parse(raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')))
      if (value !== undefined) return value
      failures.push(502)
    } catch (error) {
      if (error instanceof GeminiRequestError && error.status === 422) throw error
      failures.push(error instanceof GeminiRequestError ? error.status : 502)
    }
  }
  if (failures.length && failures.every(status => status === 429)) throw new GeminiRequestError('The free AI models are at their limit. Try again later.', 429)
  throw new GeminiRequestError('The AI models could not finish this request. Try again in a moment.', 503, true)
}
