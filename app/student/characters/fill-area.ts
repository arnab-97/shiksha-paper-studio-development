export function fillArea(image: ImageData, x: number, y: number, hex: string) {
  const { width, height, data } = image
  const origin = y * width + x
  const [r, g, b] = data.subarray(origin * 4, origin * 4 + 3)
  const value = Number.parseInt(hex.slice(1), 16)
  const red = (value >> 16) & 255, green = (value >> 8) & 255, blue = value & 255
  if (Math.max(r, g, b) < 72 || (r === red && g === green && b === blue)) return null
  const output = new ImageData(new Uint8ClampedArray(data), width, height)
  const queue = new Uint32Array(width * height)
  const seen = new Uint8Array(queue.length)
  let head = 0, tail = 1
  queue[0] = origin
  seen[origin] = 1

  function enqueue(index: number) {
    if (seen[index]) return
    seen[index] = 1
    const offset = index * 4
    if (Math.abs(data[offset] - r) > 38 || Math.abs(data[offset + 1] - g) > 38 || Math.abs(data[offset + 2] - b) > 38) return
    queue[tail++] = index
  }

  while (head < tail) {
    const index = queue[head++]
    const offset = index * 4
    output.data[offset] = red
    output.data[offset + 1] = green
    output.data[offset + 2] = blue
    const col = index % width
    if (col) enqueue(index - 1)
    if (col + 1 < width) enqueue(index + 1)
    if (index >= width) enqueue(index - width)
    if (index + width < queue.length) enqueue(index + width)
  }
  return output
}
