import type { BuddyId } from './pip-buddies'

type Spot = { left: number; top: number; label: string }
export const movement = { owl: 'Fly', fox: 'Pounce', rabbit: 'Hop', otter: 'Slide' } as const
const controls = 'a,button,input,select,textarea,[role="button"],[contenteditable="true"]'

export function pickPerch(root: HTMLElement, bounds: DOMRect, buddy: DOMRect, turn: number): Spot | null {
  const obstacles: DOMRect[] = Array.from(root.querySelectorAll(`${controls},img,svg,canvas`), el => el.getBoundingClientRect())
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const range = document.createRange()
  const targets: { box: DOMRect; label: string }[] = []
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const label = node.textContent?.trim()
    const el = node.parentElement
    if (!label || !el || el.closest('script,style,[hidden],.sr-only,[aria-hidden="true"]')) continue
    range.selectNodeContents(node)
    for (const box of range.getClientRects()) {
      if (!box.width || box.bottom < bounds.top || box.top > bounds.bottom) continue
      obstacles.push(box)
      if (el.closest('h1,h2,h3,h4,p,strong') && !el.closest(controls)) targets.push({ box, label })
    }
  }
  const spots: Spot[] = []
  for (const { box, label } of targets) {
    for (const [left, top] of [[box.left, box.top - buddy.height], [box.right - buddy.width, box.top - buddy.height], [box.right + 6, box.bottom - buddy.height], [box.left - buddy.width - 6, box.bottom - buddy.height]]) {
      const right = left + buddy.width, bottom = top + buddy.height
      if (left < bounds.left || right > bounds.right || top < bounds.top || bottom > bounds.bottom || Math.hypot(left - buddy.left, top - buddy.top) < buddy.width * .65) continue
      if (obstacles.some(r => r.width && r.height && r.left < right && r.right > left && r.top < bottom && r.bottom > top)) continue
      spots.push({ left, top, label }); break
    }
  }
  if (spots.length) return spots[turn % spots.length]
  for (const fraction of [.3, .6, .12, .78]) {
    const top = bounds.top + (bounds.height - buddy.height) * fraction
    const left = bounds.right - buddy.width
    if (Math.hypot(left - buddy.left, top - buddy.top) > buddy.width / 2 && !obstacles.some(r => r.width && r.height && r.left < bounds.right && r.right > left && r.top < top + buddy.height && r.bottom > top)) return { left, top, label: 'the side of the desk' }
  }
  return null
}

export type BuddyJourney = { direction: -1 | 1; progress: () => number }
export const travelDuration = { owl: 1420, rabbit: 1220, fox: 1050, otter: 1200 }
export const unit = (n: number) => Math.max(0, Math.min(1, n))
const smooth = (n: number) => n * n * (3 - 2 * n)
const parabola = (n: number) => 4 * n * (1 - n)
const pulse = (t: number, at: number, spread: number) => smooth(unit(1 - Math.abs(t - at) / spread))

export function travelPose(id: BuddyId, t: number) {
  const step = unit((t - .12) / .75)
  const hop = (step * 3) % 1
  const active = step > 0 && step < 1
  const arc = parabola(step)
  const brace = pulse(t, .085, .085) * .8 + pulse(t, .9, .085) * .63
  const gait = smooth(unit(step * 6)) * smooth(unit((1 - step) * 5))
  switch (id) {
    case 'owl': return { distance: smooth(step), lift: smooth(step) * (1 - step ** 3) * 90, tilt: -8 * gait + 15 * pulse(t, .83, .16), brace, gait, step, tuck: arc * .72, beat: Math.sin(step * Math.PI * 7) }
    case 'rabbit': return { distance: step, lift: parabola(hop) * 34, tilt: active ? (hop - .5) * parabola(hop) * 29 : 0, brace: brace + (active ? (1 - parabola(hop)) ** 4 * .38 : 0), gait, step, tuck: parabola(hop), beat: Math.sin(hop * Math.PI * 2) }
    case 'fox': return { distance: step ** 1.16, lift: arc * 54, tilt: (step - .5) * arc * 45, brace, gait, step, tuck: arc, beat: Math.sin(step * Math.PI * 2) }
    case 'otter': return { distance: 1 - (1 - step) ** 2.4, lift: pulse(t, .22, .13) * 10, tilt: gait * 44, brace, gait, step, tuck: gait * .8, beat: Math.sin(step * Math.PI * 3) }
  }
}

export function travelFrames(id: BuddyId, start: DOMRect, end: Spot, bounds: DOMRect): Keyframe[] {
  return Array.from({ length: 61 }, (_, i) => {
    const t = i / 60
    const { distance, lift, tilt } = travelPose(id, t)
    const base = start.top + (end.top - start.top) * distance
    const y = Math.max(bounds.top, base - lift)
    const sign = end.left > start.left ? 1 : -1
    return { offset: t, transform: `translate(${(start.left - end.left) * (1 - distance)}px, ${y - end.top}px) rotate(${sign * tilt}deg)` }
  })
}
