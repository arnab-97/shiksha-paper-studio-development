import type { BuddyId } from './pip-buddies'
import { travelPose } from './pip-motion'

type Spot = { left: number; top: number; label: string }
export const movement = { owl: 'Fly', fox: 'Trot', rabbit: 'Hop', otter: 'Waddle', puppy: 'Bound' } as const
const controls = 'a,button,input,select,textarea,[role="button"],[contenteditable="true"]'

export function pickPerch(root: HTMLElement, bounds: DOMRect, buddy: DOMRect, turn: number, id: BuddyId): Spot | null {
  const obstacles: DOMRect[] = Array.from(root.querySelectorAll(`${controls},img,svg,canvas`), el => el.getBoundingClientRect())
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const range = document.createRange()
  const targets: { box: DOMRect; label: string; assessment: boolean }[] = []
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const label = node.textContent?.trim()
    const el = node.parentElement
    if (!label || !el || el.closest('script,style,[hidden],.sr-only,[aria-hidden="true"]')) continue
    range.selectNodeContents(node)
    for (const box of range.getClientRects()) {
      if (!box.width || box.bottom < bounds.top || box.top > bounds.bottom) continue
      obstacles.push(box)
      if (el.closest('h1,h2,h3,h4,p,strong') && !el.closest(controls)) targets.push({ box, label, assessment: !!el.closest('.field-assessment-row h4') })
    }
  }
  const spots: Spot[] = [], assessmentSpots: Spot[] = []
  for (const { box, label, assessment } of targets) {
    for (const [left, top] of [[box.left, box.top - buddy.height], [box.right - buddy.width, box.top - buddy.height], [box.right + 6, box.bottom - buddy.height], [box.left - buddy.width - 6, box.bottom - buddy.height]]) {
      const right = left + buddy.width, bottom = top + buddy.height
      if (left < bounds.left || right > bounds.right || top < bounds.top || bottom > bounds.bottom || Math.hypot(left - buddy.left, top - buddy.top) < buddy.width * .65) continue
      if (obstacles.some(r => r.width && r.height && r.left < right && r.right > left && r.top < bottom && r.bottom > top)) continue
      const spot = { left, top, label }
      spots.push(spot)
      if (assessment) assessmentSpots.push(spot)
      break
    }
  }
  const candidates = id === 'owl' && assessmentSpots.length ? assessmentSpots : spots
  if (candidates.length) return candidates[turn % candidates.length]
  for (const fraction of [.3, .6, .12, .78]) {
    const top = bounds.top + (bounds.height - buddy.height) * fraction
    const left = bounds.right - buddy.width
    if (Math.hypot(left - buddy.left, top - buddy.top) > buddy.width / 2 && !obstacles.some(r => r.width && r.height && r.left < bounds.right && r.right > left && r.top < top + buddy.height && r.bottom > top)) return { left, top, label: 'the side of the desk' }
  }
  return null
}

export type BuddyJourney = { direction: -1 | 1; duration: number; progress: () => number }
export const travelDuration = { owl: 1250, rabbit: 1080, fox: 1050, otter: 1160, puppy: 1120 }

export function travelFrames(id: BuddyId, start: DOMRect, end: Spot, bounds: DOMRect): Keyframe[] {
  const liftScale = Math.min(1, Math.hypot(end.left - start.left, end.top - start.top) / 80)
  return Array.from({ length: 61 }, (_, i) => {
    const t = i / 60
    const { distance, lift } = travelPose(id, t)
    const base = start.top + (end.top - start.top) * distance
    const headroom = Math.max(0, base - bounds.top)
    const y = Math.max(bounds.top, Math.min(bounds.bottom - start.height, base - lift * liftScale * Math.min(1, headroom / 34)))
    const x = Math.max(bounds.left, Math.min(bounds.right - start.width, start.left + (end.left - start.left) * distance))
    return { offset: t, translate: `${x - end.left}px ${y - end.top}px` }
  })
}
