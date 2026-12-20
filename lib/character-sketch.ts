import 'server-only'

import { createCanvas, loadImage } from '@napi-rs/canvas'
import { z } from 'zod'
import type { AvatarGender } from './student-avatar-options'
import { studentAvatarPrompt, type AvatarArtStyle } from './student-avatar-prompt'

const SIZE = 512
const MAX_PNG = 800_000
const MAX_MODEL_IMAGE_BYTES = 5_000_000
const MAX_PROVIDER_JSON_BYTES = 7_000_000
const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])

const cloudflareResponseSchema = z.object({
  success: z.boolean().optional(),
  result: z.object({ image: z.string().min(1) }).optional(),
  errors: z.array(z.object({ message: z.string().optional() }).passthrough()).optional(),
}).passthrough()

type CharacterSketchErrorCode = 'not_configured' | 'credentials' | 'daily_limit' | 'provider_failed' | 'invalid_output'

export class CharacterSketchError extends Error {
  constructor(readonly code: CharacterSketchErrorCode) {
    super(code)
    this.name = 'CharacterSketchError'
  }
}

function decodeModelImage(value: string) {
  if (value.length > Math.ceil(MAX_MODEL_IMAGE_BYTES / 3) * 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) {
    throw new CharacterSketchError('invalid_output')
  }
  const data = Buffer.from(value, 'base64')
  const isPng = data.length >= 33 && data.subarray(0, 8).equals(PNG_SIGNATURE)
  const isJpeg = data.length >= 4 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff
  if (data.length > MAX_MODEL_IMAGE_BYTES || (!isPng && !isJpeg)) throw new CharacterSketchError('invalid_output')
  return data
}

async function readProviderJson(response: Response) {
  const contentLength = Number(response.headers.get('content-length') ?? 0)
  if (contentLength > MAX_PROVIDER_JSON_BYTES || !response.body) throw new CharacterSketchError('provider_failed')

  const reader = response.body.getReader()
  const chunks: Buffer[] = []
  let length = 0
  try {
    while (true) {
      const chunk = await reader.read()
      if (chunk.done) break
      length += chunk.value.byteLength
      if (length > MAX_PROVIDER_JSON_BYTES) {
        await reader.cancel()
        throw new CharacterSketchError('provider_failed')
      }
      chunks.push(Buffer.from(chunk.value))
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown
  } catch (cause) {
    if (cause instanceof CharacterSketchError) throw cause
    throw new CharacterSketchError('provider_failed')
  } finally {
    reader.releaseLock()
  }
}

export async function requestGeneratedImage(prompt: string) {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim() ?? ''
  const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim() ?? ''
  if (!/^[a-f0-9]{32}$/i.test(accountId) || !apiToken) throw new CharacterSketchError('not_configured')

  let response: Response
  try {
    response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/@cf/black-forest-labs/flux-1-schnell`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiToken}`, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ prompt, steps: 4 }),
      cache: 'no-store',
      signal: AbortSignal.timeout(50_000),
    })
  } catch {
    throw new CharacterSketchError('provider_failed')
  }

  const raw = await readProviderJson(response)
  const parsed = cloudflareResponseSchema.safeParse(raw)
  const providerMessages = parsed.success ? (parsed.data.errors ?? []).map(error => error.message ?? '').join(' ') : ''
  if (response.status === 429 || /neuron|daily.{0,24}limit|quota/i.test(providerMessages)) throw new CharacterSketchError('daily_limit')
  if (response.status === 401 || response.status === 403) throw new CharacterSketchError('credentials')
  if (!response.ok || !parsed.success || parsed.data.success !== true || !parsed.data.result?.image) {
    throw new CharacterSketchError('provider_failed')
  }
  return decodeModelImage(parsed.data.result.image)
}

async function createAvatarPng(data: Buffer) {
  try {
    const source = await loadImage(data)
    if (source.width < 64 || source.height < 64 || source.width > 4096 || source.height > 4096) {
      throw new CharacterSketchError('invalid_output')
    }
    const canvas = createCanvas(SIZE, SIZE)
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#edf2ff'
    ctx.fillRect(0, 0, SIZE, SIZE)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    const scale = Math.min((SIZE * 0.9) / source.width, (SIZE * 0.9) / source.height)
    const width = source.width * scale
    const height = source.height * scale
    ctx.drawImage(source, (SIZE - width) / 2, (SIZE - height) / 2, width, height)
    const png = await canvas.encode('png')
    if (png.length < 33 || png.length > MAX_PNG) throw new CharacterSketchError('invalid_output')
    return Buffer.from(png)
  } catch (cause) {
    if (cause instanceof CharacterSketchError) throw cause
    throw new CharacterSketchError('invalid_output')
  }
}

export async function avatarFromDescription(description: string, style: AvatarArtStyle, gender: AvatarGender) {
  return createAvatarPng(await requestGeneratedImage(studentAvatarPrompt(description, style, gender)))
}
