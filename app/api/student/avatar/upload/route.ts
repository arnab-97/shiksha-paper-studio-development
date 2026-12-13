import { createCanvas, loadImage } from '@napi-rs/canvas'
import { getActiveCharacterStudent } from '@/lib/student-characters'
import { createAdminClient } from '@/lib/supabase/admin'

export const runtime = 'nodejs'

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024
const MAX_STORED_BYTES = 800_000
const MAX_IMAGE_DIMENSION = 4096
const MAX_IMAGE_PIXELS = 16_777_216
const responseHeaders = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Resource-Policy': 'same-origin',
}

function reply(body: unknown, status = 200) {
  return Response.json(body, { status, headers: responseHeaders })
}

function isAllowedImageType(request: Request) {
  const contentType = request.headers.get('content-type')?.split(';')[0]?.trim()
  return contentType === 'image/png' || contentType === 'image/jpeg' || contentType === 'image/webp'
}

function isAllowedMutation(request: Request) {
  const site = request.headers.get('sec-fetch-site')
  if (site && site !== 'same-origin' && site !== 'none') return false
  const origin = request.headers.get('origin')
  if (!origin) return true
  try {
    return new URL(origin).origin === new URL(request.url).origin
  } catch {
    return false
  }
}

function matchesImageSignature(image: Buffer, contentType: string) {
  if (contentType === 'image/png') {
    return image.length >= 8 && image.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  }
  if (contentType === 'image/jpeg') {
    return image.length >= 3 && image[0] === 0xff && image[1] === 0xd8 && image[2] === 0xff
  }
  return contentType === 'image/webp'
    && image.length >= 12
    && image.toString('ascii', 0, 4) === 'RIFF'
    && image.toString('ascii', 8, 12) === 'WEBP'
}

function readImageDimensions(image: Buffer, contentType: string) {
  if (contentType === 'image/png') {
    if (image.length < 24 || image.toString('ascii', 12, 16) !== 'IHDR') return null
    return { width: image.readUInt32BE(16), height: image.readUInt32BE(20) }
  }

  if (contentType === 'image/jpeg') {
    let offset = 2
    while (offset + 4 <= image.length) {
      if (image[offset] !== 0xff) {
        offset += 1
        continue
      }
      while (image[offset] === 0xff) offset += 1
      const marker = image[offset]
      offset += 1
      if (marker === undefined || marker === 0xd9 || marker === 0xda) break
      if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) continue
      if (offset + 2 > image.length) return null
      const segmentLength = image.readUInt16BE(offset)
      if (segmentLength < 2 || offset + segmentLength > image.length) return null
      const isStartOfFrame = [0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)
      if (isStartOfFrame && segmentLength >= 7) {
        return { height: image.readUInt16BE(offset + 3), width: image.readUInt16BE(offset + 5) }
      }
      offset += segmentLength
    }
    return null
  }

  if (contentType === 'image/webp' && image.length >= 30) {
    const chunkType = image.toString('ascii', 12, 16)
    if (chunkType === 'VP8X') {
      const width = 1 + image[24] + (image[25] << 8) + (image[26] << 16)
      const height = 1 + image[27] + (image[28] << 8) + (image[29] << 16)
      return { width, height }
    }
    if (chunkType === 'VP8 ' && image[23] === 0x9d && image[24] === 0x01 && image[25] === 0x2a) {
      return { width: image.readUInt16LE(26) & 0x3fff, height: image.readUInt16LE(28) & 0x3fff }
    }
    if (chunkType === 'VP8L' && image[20] === 0x2f) {
      const second = image[22]
      return {
        width: 1 + ((second & 0x3f) << 8) + image[21],
        height: 1 + ((image[24] & 0x0f) << 10) + (image[23] << 2) + ((second & 0xc0) >> 6),
      }
    }
  }

  return null
}

async function readBoundedImage(request: Request): Promise<Buffer | null> {
  if (!request.body) return null
  const reader = request.body.getReader()
  const chunks: Buffer[] = []
  let length = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      length += value.byteLength
      if (length > MAX_UPLOAD_BYTES) {
        await reader.cancel()
        return null
      }
      chunks.push(Buffer.from(value))
    }
    return Buffer.concat(chunks, length)
  } catch {
    return null
  } finally {
    reader.releaseLock()
  }
}

export async function POST(request: Request) {
  try {
    const student = await getActiveCharacterStudent()
    if (!student) return reply({ error: 'Sign in to your student account to upload a picture.' }, 401)
    if (!isAllowedMutation(request)) return reply({ error: 'This request is not allowed.' }, 403)

    const contentType = request.headers.get('content-type')?.split(';')[0]?.trim() ?? ''
    if (!isAllowedImageType(request)) return reply({ error: 'Choose a PNG, JPG, or WebP image.' }, 415)
    const declaredLength = Number(request.headers.get('content-length') ?? 0)
    if (Number.isFinite(declaredLength) && declaredLength > MAX_UPLOAD_BYTES) {
      return reply({ error: 'Choose an image smaller than 5 MB.' }, 413)
    }
    const imageBytes = await readBoundedImage(request)
    if (!imageBytes) return reply({ error: 'Choose a non-empty image smaller than 5 MB.' }, 400)
    if (!matchesImageSignature(imageBytes, contentType)) {
      return reply({ error: 'The selected file does not match its image type. Choose a PNG, JPG, or WebP image.' }, 415)
    }

    const sourceDimensions = readImageDimensions(imageBytes, contentType)
    if (!sourceDimensions) return reply({ error: 'The selected file has invalid image dimensions.' }, 400)
    if (
      sourceDimensions.width < 64
      || sourceDimensions.height < 64
      || sourceDimensions.width > MAX_IMAGE_DIMENSION
      || sourceDimensions.height > MAX_IMAGE_DIMENSION
      || sourceDimensions.width * sourceDimensions.height > MAX_IMAGE_PIXELS
    ) {
      return reply({ error: 'Choose an image at least 64 pixels wide and tall, with no side over 4,096 pixels.' }, 400)
    }

    let avatarPng: Buffer
    try {
      const source = await loadImage(imageBytes)
      if (source.width < 64 || source.height < 64 || source.width > MAX_IMAGE_DIMENSION || source.height > MAX_IMAGE_DIMENSION || source.width * source.height > MAX_IMAGE_PIXELS) {
        return reply({ error: 'Choose an image at least 64 pixels wide and tall, with no side over 4,096 pixels.' }, 400)
      }
      const cropSize = Math.min(source.width, source.height)
      const cropX = (source.width - cropSize) / 2
      const cropY = (source.height - cropSize) / 2
      let encoded: Buffer | null = null
      for (const size of [512, 384, 256]) {
        const canvas = createCanvas(size, size)
        const context = canvas.getContext('2d')
        context.drawImage(source, cropX, cropY, cropSize, cropSize, 0, 0, size, size)
        const candidate = Buffer.from(await canvas.encode('png'))
        if (candidate.length <= MAX_STORED_BYTES) {
          encoded = candidate
          break
        }
      }
      if (!encoded || encoded.length < 33) {
        return reply({ error: 'This image could not be resized enough to save. Choose a simpler or smaller picture.' }, 400)
      }
      avatarPng = encoded
    } catch {
      return reply({ error: 'The selected file could not be decoded as an image.' }, 400)
    }

    const { data: updatedAt, error } = await createAdminClient().rpc('replace_student_avatar', {
      p_student: student.id,
      p_png: `\\x${avatarPng.toString('hex')}`,
    })
    if (error?.code === 'CH001') return reply({ error: 'Sign in again to continue.' }, 401)
    if (error) throw error
    if (typeof updatedAt !== 'string') throw new Error('Avatar update timestamp was not returned.')
    return reply({ updatedAt })
  } catch {
    return reply({ error: 'Your picture could not be saved. Please try again.' }, 500)
  }
}
