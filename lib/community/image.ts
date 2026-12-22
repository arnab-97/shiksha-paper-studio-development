import 'server-only'
import sharp from 'sharp'
import { CommunityError } from './server'
import { communityImageLimit } from './types'

export async function normalizeCommunityImage(data: string) {
  try {
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(data) || data.length % 4 !== 0) throw new Error()
    const bytes = Buffer.from(data, 'base64')
    if (!bytes.length || bytes.length > communityImageLimit) throw new Error()
    const image = sharp(bytes, { limitInputPixels: 16_000_000, failOn: 'error' })
    const info = await image.metadata()
    if (!info.format || !['jpeg', 'png', 'webp'].includes(info.format) || (info.pages ?? 1) !== 1) throw new Error()
    const cleaned = await image.rotate().resize({ width: 1280, height: 1280, fit: 'inside', withoutEnlargement: true }).webp({ quality: 83 }).toBuffer()
    if (cleaned.length > 750_000) throw new Error()
    return cleaned.toString('base64')
  } catch {
    throw new CommunityError(400, 'Choose a still JPG, PNG, or WebP image up to 2 MB and 16 megapixels.')
  }
}
