const API_BASE_URL = (process.env.NVIDIA_BASE_URL || 'https://integrate.api.nvidia.com/v1').replace(/\/$/, '')
export const MODEL_IDS = {
  generation: process.env.NVIDIA_GENERATION_MODEL || 'nvidia/nemotron-3.5-super-vl-120b-a12b',
  parser: process.env.NVIDIA_PARSER_MODEL || 'nvidia/nemotron-3.5-parse',
  fast: process.env.NVIDIA_FAST_MODEL || 'nvidia/nemotron-3.5-lightning-30b-a3b',
}

type Message = { role: 'system' | 'user'; content: string | Array<{ type: string; text?: string; image_url?: { url: string } }> }

type ChatOptions = { model: string; messages: Message[]; maxTokens?: number; json?: boolean; timeoutMs?: number }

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

export async function nvidiaChat({ model, messages, maxTokens = 4096, json = false, timeoutMs = 90_000 }: ChatOptions): Promise<string> {
  const key = process.env.NVIDIA_API_KEY
  if (!key) throw new NvidiaServiceError('NVIDIA_API_KEY is not configured.', 503)
  let lastStatus = 0

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(`${API_BASE_URL}/chat/completions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          model,
          messages,
          max_tokens: maxTokens,
          ...(json ? { response_format: { type: 'json_object' } } : {}),
        }),
        cache: 'no-store',
        signal: AbortSignal.timeout(timeoutMs),
      })
      if (response.ok) {
        const result = await response.json() as { choices?: Array<{ message?: { content?: string } }> }
        const content = result.choices?.[0]?.message?.content
        if (typeof content !== 'string' || !content.trim()) throw new NvidiaServiceError('NVIDIA returned an empty response.', 502)
        return content
      }
      lastStatus = response.status
      if (![429, 500, 502, 503, 504].includes(response.status) || attempt === 2) {
        if ([401, 403].includes(response.status)) throw new NvidiaServiceError('NVIDIA authentication was rejected. Check the server-side key and model access.', response.status)
        if (response.status === 429) throw new NvidiaServiceError('NVIDIA rate limit reached. Please retry shortly.', 429)
        throw new NvidiaServiceError('NVIDIA could not complete the request.', response.status)
      }
    } catch (error) {
      if (error instanceof NvidiaServiceError) throw error
      if (attempt === 2) throw new NvidiaServiceError('NVIDIA request timed out or the service is unavailable.', 504)
    }
    await new Promise(resolve => setTimeout(resolve, 450 * (attempt + 1)))
  }

  throw new NvidiaServiceError('NVIDIA service is temporarily unavailable.', lastStatus || 503)
}

export function extractJsonObject(content: string) {
  const normalized = content.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  const start = normalized.indexOf('{')
  const end = normalized.lastIndexOf('}')
  if (start < 0 || end <= start) throw new NvidiaServiceError('The AI response did not contain a valid JSON object.', 502)
  return JSON.parse(normalized.slice(start, end + 1)) as unknown
}
