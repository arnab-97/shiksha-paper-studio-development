import 'server-only'

import { createCanvas, loadImage, type SKRSContext2D } from '@napi-rs/canvas'

const SIZE = 512
const MAX_PNG = 800_000
const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])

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

function trace(ctx: SKRSContext2D, draw: () => void, closed = false) {
  ctx.beginPath()
  draw()
  if (closed) { ctx.closePath(); ctx.fill() }
  ctx.stroke()
}

export async function sketchFromDescription(description: string) {
  const words = description.toLowerCase()
  const kind = /\b(robot|bot|android|cyborg)\b/.test(words) ? 'robot'
    : /\b(bunny|rabbit|hare)\b/.test(words) ? 'bunny'
    : /\b(bear|panda|teddy)\b/.test(words) ? 'bear'
    : /\b(fox|cat|kitten|wolf|dog|puppy|dragon)\b/.test(words) ? 'pointed' : 'mascot'
  const space = /\b(astronaut|space|moon|planet|helmet)\b/.test(words)
  const magic = /\b(magic|wizard|witch|wand|fairy)\b/.test(words)
  const scarf = /\b(scarf|winter|superhero|cape)\b/.test(words)
  const glasses = /\b(glasses|goggles|spectacles)\b/.test(words)
  const canvas = createCanvas(SIZE, SIZE)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, SIZE, SIZE)
  ctx.strokeStyle = '#19243a'
  ctx.lineWidth = 6
  ctx.lineJoin = ctx.lineCap = 'round'

  const ellipse = (x: number, y: number, rx: number, ry: number) => trace(ctx, () => ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2), true)
  const line = (points: number[][]) => trace(ctx, () => points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
  function star(x: number, y: number, size: number) {
    trace(ctx, () => {
      for (let i = 0; i < 8; i++) {
        const angle = i * Math.PI / 4
        const radius = i % 2 ? size * .38 : size
        const px = x + Math.cos(angle) * radius, py = y + Math.sin(angle) * radius
        if (!i) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
    }, true)
  }

  if (space || magic) { star(86, 134, 21); star(411, 215, 16); star(102, 350, 15) }
  if (space) { ellipse(405, 103, 25, 22); trace(ctx, () => ctx.ellipse(405, 103, 40, 9, -.37, 0, Math.PI * 2)) }

  if (kind === 'robot') {
    line([[256, 174], [256, 111]])
    ellipse(256, 98, 14, 14)
    for (const x of [180, 333]) ellipse(x, 329, 34, 21)
    for (const x of [218, 294]) ellipse(x, 411, 29, 30)
    trace(ctx, () => ctx.roundRect(188, 287, 136, 131, 27), true)
    trace(ctx, () => ctx.roundRect(148, 140, 216, 161, 48), true)
    trace(ctx, () => ctx.roundRect(207, 333, 98, 49, 14), true)
    for (const x of [230, 256, 282]) ellipse(x, 357, 6, 6)
  } else {
    if (kind === 'bunny') {
      for (const x of [211, 300]) { ellipse(x, 131, 28, 70); ellipse(x, 119, 12, 41) }
    } else if (kind === 'pointed') {
      for (const x of [195, 317]) {
        trace(ctx, () => { ctx.moveTo(x - 44, 220); ctx.quadraticCurveTo(x - 50, 105, x - 25, 111); ctx.quadraticCurveTo(x + 11, 141, x + 42, 189) }, true)
      }
      trace(ctx, () => { ctx.moveTo(304, 363); ctx.quadraticCurveTo(399, 363, 395, 294); ctx.quadraticCurveTo(448, 363, 359, 414); ctx.lineTo(303, 408) }, true)
    } else {
      const rx = kind === 'bear' ? 34 : 24
      for (const x of [172, 340]) { ellipse(x, 175, rx, rx); ellipse(x, 175, 12, 12) }
    }
    for (const x of [182, 330]) ellipse(x, 330, 25, 31)
    for (const x of [214, 298]) ellipse(x, 411, 34, 28)
    ellipse(256, 349, 75, 76)
    ellipse(256, 360, 40, 44)
    ellipse(256, 230, 110, 85)
    ellipse(256, 240, 10, 6)
  }
  if (space) {
    trace(ctx, () => { ctx.moveTo(127, 255); ctx.bezierCurveTo(88, 70, 420, 70, 385, 255); ctx.bezierCurveTo(368, 340, 143, 340, 127, 255) })
  }
  if (glasses) { ellipse(217, 221, 27, 23); ellipse(295, 221, 27, 23); line([[245, 220], [267, 220]]) }
  for (const x of [218, 294]) {
    ctx.fillStyle = '#19243a'
    ellipse(x, 221, 6, 9)
    ctx.fillStyle = '#fff'
  }
  trace(ctx, () => { ctx.moveTo(236, 260); ctx.quadraticCurveTo(256, 276, 276, 260) })
  if (scarf) {
    trace(ctx, () => ctx.roundRect(190, 296, 132, 30, 13), true)
    trace(ctx, () => { ctx.moveTo(289, 325); ctx.lineTo(278, 385); ctx.lineTo(305, 372); ctx.lineTo(318, 325) }, true)
  }
  if (magic) { line([[350, 355], [386, 285]]); star(389, 268, 21) }
  return canvas.encode('png')
}
