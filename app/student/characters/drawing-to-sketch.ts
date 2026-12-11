export const PAPER_SIZE = 512

export async function drawingToSketch(file: File) {
  if (!['image/png', 'image/jpeg'].includes(file.type) || file.size > 8_000_000) {
    throw new Error('Choose a PNG or JPEG drawing smaller than 8 MB.')
  }
  const image = await createImageBitmap(file).catch(() => { throw new Error('This drawing could not be opened. Try another image.') })
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = PAPER_SIZE
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) { image.close(); throw new Error('Drawing conversion is not available in this browser.') }
  try {
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, PAPER_SIZE, PAPER_SIZE)
    const ratio = (PAPER_SIZE - 40) / Math.max(image.width, image.height)
    const width = image.width * ratio, height = image.height * ratio
    ctx.drawImage(image, (PAPER_SIZE - width) / 2, (PAPER_SIZE - height) / 2, width, height)
    const pixels = ctx.getImageData(0, 0, PAPER_SIZE, PAPER_SIZE)
    const { data } = pixels
    const luma = new Uint8Array(PAPER_SIZE * PAPER_SIZE)
    for (let index = 0; index < luma.length; index++) {
      const offset = index * 4
      luma[index] = Math.round(.2126 * data[offset] + .7152 * data[offset + 1] + .0722 * data[offset + 2])
    }
    let ink = 0
    for (let y = 1; y < PAPER_SIZE - 1; y++) {
      for (let x = 1; x < PAPER_SIZE - 1; x++) {
        const index = y * PAPER_SIZE + x
        const neighbors = Math.max(luma[index - 1], luma[index + 1], luma[index - PAPER_SIZE], luma[index + PAPER_SIZE])
        const line = luma[index] < 100 || neighbors - luma[index] > 33
        const shade = line ? 33 : 255
        if (line) ink++
        data[index * 4] = data[index * 4 + 1] = data[index * 4 + 2] = shade
      }
    }
    if (ink < 80) throw new Error('No clear lines were found. Try a darker drawing on a light background.')
    ctx.putImageData(pixels, 0, 0)
    return canvas.toDataURL('image/png').split(',')[1]
  } finally {
    image.close()
  }
}
