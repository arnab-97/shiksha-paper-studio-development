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

type StorybookFailure = 'unavailable' | 'model-capacity' | 'temporary-quota' | 'daily-quota' | 'truncated' | 'invalid' | 'refused' | 'configuration' | 'timeout' | 'unknown'
export class StorybookGeminiError extends GeminiRequestError {
  constructor(readonly kind: StorybookFailure, message: string, status: number, readonly retryAfterMs?: number) {
    super(message, status, kind !== 'unknown')
  }
}

export async function storybookHttpError(response: Response) {
  const status = response.status
  const body = await response.json().catch(() => null)
  const details = Array.isArray(body?.error?.details) ? body.error.details : []
  const quota = details.flatMap((detail: { violations?: unknown }) => Array.isArray(detail.violations) ? detail.violations : [])
  const quotaKinds = quota.map((item: { quotaId?: string; quotaMetric?: string }) => `${item.quotaId ?? ''} ${item.quotaMetric ?? ''}`).join(' ')
  const retryDelay = details.find((item: { retryDelay?: string }) => typeof item?.retryDelay === 'string')?.retryDelay
  const raw = response.headers.get('retry-after')
  const delay = typeof retryDelay === 'string' && /^\d+(?:\.\d+)?s$/.test(retryDelay) ? Number(retryDelay.slice(0, -1)) * 1000 : 0
  const headerDelay = raw && /^\d+$/.test(raw) ? Number(raw) * 1000 : raw ? Date.parse(raw) - Date.now() : 0
  const retryAfterMs = Math.max(0, Number.isFinite(headerDelay) ? headerDelay : 0, Number.isFinite(delay) ? delay : 0) || undefined
  if (status === 429 && /per.?day|daily|\brpd\b/i.test(quotaKinds)) return new StorybookGeminiError('daily-quota', 'The AI service reached its daily limit. Try again after the provider resets it.', 429, retryAfterMs)
  if (status === 429) {
    const perModel = quota.length > 0 && quota.every((item: { quotaDimensions?: { model?: string } }) => !!item.quotaDimensions?.model && item.quotaDimensions.model !== 'global')
    return new StorybookGeminiError(perModel ? 'model-capacity' : 'temporary-quota', 'The AI service is at capacity. Your saved pages are safe.', 429, retryAfterMs)
  }
  if (status === 503 || status === 529) return new StorybookGeminiError('model-capacity', 'The AI service is at capacity. Your saved pages are safe.', 503, retryAfterMs)
  if (status === 408 || (status >= 500 && status <= 599)) return new StorybookGeminiError('unavailable', 'The AI service did not confirm the outcome. This request won’t be sent again automatically.', 502, retryAfterMs)
  if (status === 404 && body?.error?.status === 'NOT_FOUND') return new StorybookGeminiError('unavailable', 'The configured AI model is unavailable.', 503)
  if ([400, 401, 403, 404].includes(status)) return new StorybookGeminiError('configuration', 'The AI service is not configured correctly. You can keep writing by hand.', 503)
  return new StorybookGeminiError('unknown', 'The AI service did not confirm the outcome. This request won’t be sent again automatically.', 502)
}

type GeminiRequest = { apiKey: string; systemInstruction: string; turns: GeminiTurn[]; signal?: AbortSignal; options?: { json?: boolean; maxOutputTokens?: number; timeoutMs?: number; temperature?: number; model?: string; minimalThinking?: boolean; storybook?: boolean; safetySettings?: { category: string; threshold: string }[] } }

export async function generateGeminiReply({ apiKey, systemInstruction, turns, signal, options }: GeminiRequest) {
  const model = options?.model ?? GEMINI_CHAT_MODEL
  const minimalThinking = options?.minimalThinking && /^gemini-3[.-]/.test(model)
  const response = await fetch(`${GEMINI_API_BASE}/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents: turns,
      safetySettings: options?.safetySettings,
      generationConfig: { maxOutputTokens: Math.min(options?.maxOutputTokens ?? 700, 6500), temperature: options?.temperature ?? 0.7, ...(options?.json ? { responseMimeType: 'application/json' } : {}), ...(minimalThinking ? { thinkingConfig: { thinkingLevel: 'minimal' } } : {}) },
    }),
    cache: 'no-store',
    signal: AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(Math.min(options?.timeoutMs ?? 60_000, 60_000))]),
  })
  if (!response.ok) {
    if (options?.storybook) throw await storybookHttpError(response)
    if (response.status === 429) throw new GeminiRequestError('Gemini free-tier limit reached for this key. Try again in a few minutes.', 429)
    throw new GeminiRequestError('Gemini could not complete the request.', response.status)
  }
  const result = (await response.json()) as { promptFeedback?: { blockReason?: string }; candidates?: Array<{ finishReason?: string; content?: { parts?: Array<{ text?: string; thought?: boolean }> } }> }
  const candidate = result.candidates?.[0]
  if (result.promptFeedback?.blockReason || ['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII', 'IMAGE_SAFETY', 'MODEL_ARMOR'].includes(candidate?.finishReason ?? '')) {
    if (options?.storybook) throw new StorybookGeminiError('refused', 'The AI service declined this content.', 422)
    throw new GeminiRequestError('Gemini declined this content.', 422)
  }
  const text = candidate?.content?.parts?.filter(part => !part.thought).map(part => part.text ?? '').join('').trim() ?? ''
  if (options?.storybook && candidate?.finishReason === 'MAX_TOKENS') throw new StorybookGeminiError('truncated', 'The AI reply exceeded its output limit.', 502)
  if (options?.storybook && candidate?.finishReason !== 'STOP') throw new StorybookGeminiError('unknown', 'The AI service did not confirm a complete result.', 502)
  if (!text || (options?.json && candidate?.finishReason === 'MAX_TOKENS')) throw new GeminiRequestError('Gemini returned an incomplete reply.', 502, true)
  return text
}

export const storyModels = [...new Set([GEMINI_CHAT_MODEL, 'gemini-3.5-flash-lite', 'gemini-3-flash-preview', 'gemini-3.1-flash-lite-preview'])]

const retryable = new Set(['unavailable', 'model-capacity'])

function structuredFailure(error: unknown): StorybookGeminiError {
  if (error instanceof StorybookGeminiError) return error
  if (error instanceof Error && error.name === 'TimeoutError') return new StorybookGeminiError('timeout', 'The AI service took too long to respond.', 504)
  if (error instanceof GeminiRequestError) {
    if (error.status === 422) return new StorybookGeminiError('refused', 'The AI service declined this content.', 422)
    if (error.status === 429) return new StorybookGeminiError('temporary-quota', error.message, 429)
    if ([400, 401, 403].includes(error.status)) return new StorybookGeminiError('configuration', error.message, 503)
    if (error.unusable) return new StorybookGeminiError('invalid', 'The AI service returned no usable text.', 502)
  }
  return new StorybookGeminiError('unavailable', 'The AI service did not confirm the outcome.', 502)
}

export async function generateGeminiStructuredReply<T>(request: GeminiRequest, validate: (value: unknown) => T | undefined): Promise<T> {
  const deadline = Date.now() + (request.options?.timeoutMs ?? 22_000)
  let last = new StorybookGeminiError('unavailable', 'The approved AI models are unavailable.', 503)
  for (const model of storyModels) {
    const remaining = deadline - Date.now()
    if (remaining <= 0) break
    try {
      const raw = await generateGeminiReply({ ...request, options: { ...request.options, model, json: true, minimalThinking: true, timeoutMs: remaining, storybook: true } })
      let json: unknown
      try { json = JSON.parse(raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')) } catch { /* Checked below */ }
      const value = validate(json)
      if (value !== undefined) return value
      throw new StorybookGeminiError('invalid', 'The AI reply did not match the requested format.', 502)
    } catch (error) {
      if (request.signal?.aborted) throw error
      const failure = structuredFailure(error)
      if (!retryable.has(failure.kind)) throw failure
      last = failure
    }
  }
  throw last
}
