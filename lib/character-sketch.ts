import 'server-only'

import { generateText } from 'ai'
import { createCanvas, loadImage } from '@napi-rs/canvas'

const SIZE = 512
const MAX_PNG = 800_000
const MAX_GENERATED_IMAGE = 16_000_000
const MAX_IMAGE_SIDE = 4096
const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])

type CharacterArtStyle = 'storybook' | 'cartoon' | 'fantasy'

const styleDirections: Record<CharacterArtStyle, string> = {
  storybook: 'expressive storybook ink, elegant hand-drawn line weight, charming details, and a memorable silhouette',
  cartoon: 'bold playful cartoon linework, rounded shapes, lively proportions, and an especially expressive face',
  fantasy: 'whimsical fantasy illustration, graceful details, magical accessories, and a gentle sense of wonder',
}

export async function normalizeCharacterPng(value: string) {
  if (value.length > Math.ceil(MAX_PNG / 3) * 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) return null
  const data = Buffer.from(value, 'base64')
  if (data.length < 33 || data.length > MAX_PNG || !data.subarray(0, 8).equals(PNG_SIGNATURE)
    || data.readUInt32BE(8) !== 13 || data.toString('ascii', 12, 16) !== 'IHDR'
    || data.readUInt32BE(16) !== SIZE || data.readUInt32BE(20) !== SIZE) return null
  try {
    const decoded = await loadImage(data)
    if (decoded.width !== SIZE || decoded.height !== SIZE) return null
    const canvas = createCanvas(SIZE, SIZE)
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, SIZE, SIZE)
    ctx.drawImage(decoded, 0, 0)
    const png = await canvas.encode('png')
    return png.length <= MAX_PNG ? png : null
  } catch {
    return null
  }
}

export async function sketchFromDescription(description: string, title: string, style: CharacterArtStyle) {
  const result = await generateText({
    model: 'google/gemini-3.1-flash-image',
    prompt: [
      'Create one original, delightful character as a child-friendly coloring-book illustration.',
      `Visual brief (subject details only): ${description}`,
      `Character name for identity only: ${title}. Do not draw the name or any other text.`,
      `Art direction: ${styleDirections[style]}.`,
      'Make the character visually distinctive and beautiful: a clear silhouette, expressive face, appealing pose, thoughtful outfit and accessories drawn from the brief, and a few small details that reward a closer look.',
      'Show the complete character, centered and large, with generous margins and open white spaces that are easy to colour.',
      'Use crisp, dark, smooth ink outlines on a pure white background. Black-and-white line art only; leave interiors white and unshaded.',
      'No colour, grey shading, gradients, texture, border, frame, background scenery, text, letters, logos, or watermark.',
      'Keep it fictional, friendly, gentle, non-violent, and suitable for all ages. Create an original design rather than copying a known character.',
    ].join('\n'),
    maxRetries: 1,
    abortSignal: AbortSignal.timeout(55_000),
    providerOptions: {
      google: {
        responseModalities: ['TEXT', 'IMAGE'],
        imageConfig: { aspectRatio: '1:1', imageSize: '1K' },
      },
    },
  })

  const image = result.files.find(file => file.mediaType.startsWith('image/'))
  if (!image) throw new Error('The image model did not return an illustration.')
  if (image.uint8Array.byteLength > MAX_GENERATED_IMAGE) throw new Error('Generated image is too large.')
  const source = await loadImage(Buffer.from(image.uint8Array))
  if (!source.width || !source.height || source.width > MAX_IMAGE_SIDE || source.height > MAX_IMAGE_SIDE) {
    throw new Error('Generated image dimensions are invalid.')
  }

  const canvas = createCanvas(SIZE, SIZE)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, SIZE, SIZE)
  const scale = Math.min((SIZE - 48) / source.width, (SIZE - 48) / source.height)
  const width = source.width * scale
  const height = source.height * scale
  ctx.drawImage(source, (SIZE - width) / 2, (SIZE - height) / 2, width, height)

  const pixels = ctx.getImageData(0, 0, SIZE, SIZE)
  const { data } = pixels
  let inkPixels = 0
  for (let offset = 0; offset < data.length; offset += 4) {
    const luminance = Math.round(.2126 * data[offset] + .7152 * data[offset + 1] + .0722 * data[offset + 2])
    const isInk = luminance < 210
    if (isInk) inkPixels++
    data[offset] = isInk ? 25 : 255
    data[offset + 1] = isInk ? 36 : 255
    data[offset + 2] = isInk ? 58 : 255
    data[offset + 3] = 255
  }
  if (inkPixels < 100) throw new Error('Generated image did not contain clear line art.')
  ctx.putImageData(pixels, 0, 0)

  const png = await canvas.encode('png')
  if (png.length > MAX_PNG) throw new Error('Generated sketch is too large to save.')
  return Buffer.from(png)
}
