import { GEMINI_CHAT_MODEL } from './gemini'

const API_BASE_URL = (process.env.NVIDIA_BASE_URL || 'https://integrate.api.nvidia.com/v1').replace(/\/$/, '')
export const MODEL_IDS = {
  generation: process.env.NVIDIA_GENERATION_MODEL || 'nvidia/nemotron-3.5-super-vl-120b-a12b',
  parser: process.env.NVIDIA_PARSER_MODEL || 'nvidia/nemotron-3.5-super-vl-120b-a12b',
  fast: process.env.NVIDIA_FAST_MODEL || 'nvidia/nemotron-3.5-lightning-30b-a3b',
}

type Message = { role: 'system' | 'user' | 'assistant'; content: string | Array<{ type: string; text?: string; image_url?: { url: string } }> }

type ChatOptions = { model: string; messages: Message[]; maxTokens?: number; json?: boolean; timeoutMs?: number; maxAttempts?: number; fallbackTimeoutMs?: number; fallbackJsonSchema?: Record<string, unknown>; onModel?: (model: string) => void }

export class NvidiaServiceError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = 'NvidiaServiceError'
    this.status = status
  }
}

export async function nvidiaRequest<T>(path: string): Promise<T> {
  const key = process.env.NVIDIA_API_KEY
  if (!key) throw new NvidiaServiceError('NVIDIA_API_KEY is not configured.', 503)
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(12_000),
  })
  if (!response.ok) throw new NvidiaServiceError('NVIDIA model availability check failed.', response.status)
  return response.json() as Promise<T>
}

async function nvidiaChatPrimary({ model, messages, maxTokens = 4096, json = false, timeoutMs = 90_000, maxAttempts = 3 }: ChatOptions): Promise<string> {
  const key = process.env.NVIDIA_API_KEY
  if (!key) throw new NvidiaServiceError('NVIDIA_API_KEY is not configured.', 503)
  let lastStatus = 0

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const lastAttempt = attempt === maxAttempts
    try {
      const response = await fetch(`${API_BASE_URL}/chat/completions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          model,
          messages,
          max_tokens: maxTokens,
          chat_template_kwargs: { enable_thinking: false },
          ...(json ? { response_format: { type: 'json_object' } } : {}),
        }),
        cache: 'no-store',
        signal: AbortSignal.timeout(timeoutMs),
      })
      if (response.ok) {
        const result = await response.json() as {
          choices?: Array<{
            finish_reason?: string | null
            message?: { content?: string | Array<{ type?: string; text?: string }> | null }
          }>
        }
        const choice = result.choices?.[0]
        const rawContent = choice?.message?.content
        const content = typeof rawContent === 'string'
          ? rawContent
          : Array.isArray(rawContent)
            ? rawContent.map(part => part.type === 'text' ? part.text ?? '' : '').join('')
            : ''
        if (choice?.finish_reason === 'content_filter') throw new NvidiaServiceError('NVIDIA declined this content.', 422)
        if (content.trim() && !(json && choice?.finish_reason === 'length')) return content

        lastStatus = 502
        if (lastAttempt) {
          const finishReason = choice?.finish_reason ? ` (finish reason: ${choice.finish_reason})` : ''
          throw new NvidiaServiceError(`NVIDIA completed the request without final text${finishReason}.`, 502)
        }
      } else {
        lastStatus = response.status
        if (![429, 500, 502, 503, 504].includes(response.status) || lastAttempt) {
          if ([401, 403].includes(response.status)) throw new NvidiaServiceError('NVIDIA authentication was rejected. Check the server-side key and model access.', response.status)
          if (response.status === 429) throw new NvidiaServiceError('NVIDIA rate limit reached. Please retry shortly.', 429)
          throw new NvidiaServiceError('NVIDIA could not complete the request.', response.status)
        }
      }
    } catch (error) {
      if (error instanceof NvidiaServiceError) throw error
      if (lastAttempt) throw new NvidiaServiceError('NVIDIA request timed out or the service is unavailable.', 504)
    }
    await new Promise(resolve => setTimeout(resolve, 450 * attempt))
  }

  throw new NvidiaServiceError('NVIDIA service is temporarily unavailable.', lastStatus || 503)
}

export async function checkNvidiaProvider() {
  const configured = Boolean(process.env.NVIDIA_API_KEY)
  const labels = Object.entries(MODEL_IDS)
  if (!configured) return { configured: false, connected: false, error: 'NVIDIA is not configured on the server.', models: labels.map(([name, model]) => ({ name, model, available: false, working: false })) }

  let available = new Set<string>()
  try {
    const result = await nvidiaRequest<{ data?: Array<{ id?: string }> }>('/models')
    available = new Set((result.data ?? []).map(model => model.id).filter((id): id is string => Boolean(id)))
  } catch {
    return { configured: true, connected: false, error: 'NVIDIA model availability could not be checked.', models: labels.map(([name, model]) => ({ name, model, available: false, working: false })) }
  }

  const uniqueModels = [...new Set(labels.map(([, model]) => model))]
  const checks = await Promise.all(uniqueModels.map(async model => {
    if (!available.has(model)) return [model, false] as const
    try {
      const output = await nvidiaChatPrimary({ model, messages: [{ role: 'user', content: 'Reply with the word READY.' }], maxTokens: 8, timeoutMs: 9_000, maxAttempts: 1 })
      return [model, Boolean(output.trim())] as const
    } catch {
      return [model, false] as const
    }
  }))
  const working = new Map(checks)
  const models = labels.map(([name, model]) => ({ name, model, available: available.has(model), working: working.get(model) === true }))
  const connected = models.every(model => model.available && model.working)
  return { configured: true, connected, error: connected ? undefined : 'One or more configured NVIDIA models are unavailable or did not return a test response.', models }
}

async function geminiGenerate({ messages, maxTokens = 4096, json = false, fallbackTimeoutMs = 90_000, fallbackJsonSchema }: ChatOptions) {
  const key = process.env.GCP_API_KEY
  if (!key) throw new NvidiaServiceError('Gemini fallback is not configured.', 503)
  const contents = messages.filter(message => message.role !== 'system').map(message => ({
    role: message.role === 'assistant' ? 'model' : 'user',
    parts: (typeof message.content === 'string' ? [{ type: 'text', text: message.content }] : message.content).map(part => {
      if (part.type === 'image_url' && part.image_url?.url) {
        const match = part.image_url.url.match(/^data:(image\/[\w.+-]+);base64,(.+)$/)
        if (match) return { inlineData: { mimeType: match[1], data: match[2] } }
      }
      return { text: part.text ?? '' }
    }),
  }))
  const systemInstruction = messages.filter(message => message.role === 'system').map(message => typeof message.content === 'string' ? message.content : '').join('\n\n')
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_CHAT_MODEL)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      contents,
      ...(systemInstruction ? { systemInstruction: { parts: [{ text: systemInstruction }] } } : {}),
      generationConfig: {
        maxOutputTokens: maxTokens,
        ...(json ? { responseMimeType: 'application/json', ...(fallbackJsonSchema ? { responseJsonSchema: fallbackJsonSchema } : {}) } : {}),
        ...(json && /^gemini-3[.-]/.test(GEMINI_CHAT_MODEL) ? { thinkingConfig: { thinkingLevel: 'minimal' } } : {}),
      },
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(fallbackTimeoutMs),
  })
  if (!response.ok) throw new NvidiaServiceError('Gemini fallback could not complete the request.', response.status)
  const result = await response.json() as { candidates?: Array<{ finishReason?: string; content?: { parts?: Array<{ text?: string; thought?: boolean }> } }> }
  const candidate = result.candidates?.[0]
  const text = candidate?.content?.parts?.filter(part => !part.thought).map(part => part.text ?? '').join('') ?? ''
  if (!text.trim() || (json && candidate?.finishReason === 'MAX_TOKENS')) throw new NvidiaServiceError('Gemini fallback returned an incomplete response.', 502)
  return text
}

export function nvidiaChat(options: ChatOptions): Promise<string>
export function nvidiaChat<T>(options: ChatOptions, parse: (output: string) => T): Promise<T>
export async function nvidiaChat<T>(options: ChatOptions, parse?: (output: string) => T): Promise<string | T> {
  let primaryError: unknown
  try {
    const text = await nvidiaChatPrimary(options)
    const output = parse ? parse(text) : text
    options.onModel?.(options.model)
    return output
  } catch (error) {
    if (error instanceof NvidiaServiceError && error.status === 422) throw error
    primaryError = error
  }

  try {
    const text = await geminiGenerate(options)
    const output = parse ? parse(text) : text
    options.onModel?.(`google/${GEMINI_CHAT_MODEL}`)
    return output
  } catch (error) {
    if (!parse && primaryError instanceof Error) throw primaryError
    console.warn('[ai] Chat providers failed', {
      nvidia: primaryError instanceof NvidiaServiceError ? primaryError.status : 'invalid-response',
      gemini: error instanceof NvidiaServiceError ? error.status : error instanceof SyntaxError ? 'invalid-response' : 'request-failed',
    })
    throw new NvidiaServiceError('AI providers did not return a usable response.', 502)
  }
}

export async function geminiGroundedSearch(prompt: string) {
  const key = process.env.GCP_API_KEY
  if (!key) throw new NvidiaServiceError('Topic-based generation requires the Gemini API key to be configured.', 503)
  const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], tools: [{ googleSearch: {} }] }),
    cache: 'no-store',
    signal: AbortSignal.timeout(90_000),
  })
  if (!response.ok) throw new NvidiaServiceError('Gemini web research could not complete the request.', response.status)
  const result = await response.json() as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> }; groundingMetadata?: { groundingChunks?: Array<{ web?: { title?: string; uri?: string } }> } }>
  }
  const candidate = result.candidates?.[0]
  const text = candidate?.content?.parts?.map(part => part.text ?? '').join('') ?? ''
  const sources = (candidate?.groundingMetadata?.groundingChunks ?? []).flatMap(chunk => chunk.web?.uri ? [{ title: chunk.web.title ?? chunk.web.uri, uri: chunk.web.uri }] : [])
  if (!text.trim() || !sources.length) throw new NvidiaServiceError('Gemini did not return grounded web sources for this topic. Try a more specific topic.', 502)
  return { text, sources: Array.from(new Map(sources.map(source => [source.uri, source])).values()).slice(0, 8) }
}

export function extractJsonObject(content: string) {
  const normalized = content.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  const start = normalized.indexOf('{')
  const end = normalized.lastIndexOf('}')
  if (start < 0 || end <= start) throw new NvidiaServiceError('The AI response did not contain a valid JSON object.', 502)
  return JSON.parse(normalized.slice(start, end + 1)) as unknown
}
