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

export function travelFrames(id: BuddyId, start: DOMRect, end: Spot, bounds: DOMRect): Keyframe[] {
  return Array.from({ length: 33 }, (_, i) => {
    const t = i / 32, ease = t * t * (3 - 2 * t), arc = Math.sin(Math.PI * t)
    const beat = Math.sin(Math.PI * t * (id === 'rabbit' ? 3 : 2))
    const lift = id === 'owl' ? arc * 82 : id === 'rabbit' ? Math.abs(beat) * 44 : id === 'fox' ? arc ** 2 * 64 : Math.sin(Math.PI * 2 * t) * 12
    const y = Math.min(bounds.bottom - start.height, Math.max(bounds.top, start.top + (end.top - start.top) * ease - lift))
    const tilt = (end.left > start.left ? 1 : -1) * (id === 'otter' ? arc * 30 : id === 'owl' ? beat * 9 : beat * 13)
    return { offset: t, transform: `translate(${(start.left - end.left) * (1 - ease)}px, ${y - end.top}px) rotate(${tilt}deg)` }
  })
}
