import { z } from 'zod'
import { type StoryPage } from './storybook-schema'

export const proseRanges = [[100, 150], [250, 350], [500, 650], [800, 900], [1200, 1500], [1800, 2000]] as const
export const MAX_PROSE_CHARS = 30_000
const words = new Intl.Segmenter(undefined, { granularity: 'word' })
export const proseRangeLabel = (range: readonly [number, number]) => `${range[0]}–${range[1]} words`
export const proseInput = z.strictObject({
  idea: z.string().trim().min(5).max(1500),
  language: z.string().trim().max(55),
  tone: z.string().trim().max(70),
  range: z.number().int().min(0).max(proseRanges.length - 1),
})
export const proseReasons = ['credits', 'provider-limit', 'paused', 'short', 'empty', 'safety', 'unavailable'] as const
export type ProseInput = z.infer<typeof proseInput>
export type ProseReason = typeof proseReasons[number]
export type ProseDraft = {
  id: string
  input: ProseInput
  text: string
  count: number
  state: 'writing' | 'paused' | 'ready' | 'added'
  reason: ProseReason | null
}
export type ProseEvent = { draft: ProseDraft } | { error: string }

export function countProseWords(text: string) {
  let count = 0
  for (const part of words.segment(text)) if (part.isWordLike) count++
  return count
}

export function boundProse(text: string, max: number) {
  const chars = text.slice(0, MAX_PROSE_CHARS).replace(/[\uD800-\uDBFF]$/u, '')
  let count = 0
  for (const part of words.segment(chars)) {
    if (part.isWordLike && ++count > max) return { text: chars.slice(0, part.index).trimEnd(), limited: true }
  }
  return { text: chars, limited: text.length >= MAX_PROSE_CHARS }
}

export function lastProseBreak(text: string, after: number) {
  const pending = text.slice(after)
  const breaks = pending.matchAll(/(?:[.!?।॥。！？][”’"'»）)]*\s+|\n{2,})/gu)
  let end = after
  for (const match of breaks) end = after + match.index + match[0].length
  return end
}

export function storyProsePages(text: string, available: number, makeId: (index: number) => string): StoryPage[] {
  const paragraphs = text.trim().split(/\n+/u).map(p => p.trim()).filter(Boolean)
  const total = paragraphs.reduce((sum, p) => sum + p.length, 0)
  if (!total || available < 1) return []
  const target = Math.min(7900, Math.max(900, Math.ceil(total / available) + 240))
  const groups: string[][] = []
  let length = 0
  for (const paragraph of paragraphs) {
    let rest = paragraph
    while (rest.length) {
      if (!groups.length || length > 0 && (length + rest.length > target || groups.at(-1)!.length >= 75)) {
        groups.push([])
        length = 0
      }
      const boundary = rest.length > target ? rest.lastIndexOf(' ', target) : rest.length
      let end = boundary > 0 ? boundary : Math.min(target, rest.length)
      if (/[\uD800-\uDBFF]$/u.test(rest.slice(0, end))) end--
      groups.at(-1)!.push(rest.slice(0, end))
      length += end + 1
      rest = rest.slice(end).trimStart()
    }
  }
  if (groups.length > available) {
    if (target === 7900) return []
    return packProse(paragraphs, available, makeId)
  }
  return toPages(groups, makeId)
}

function packProse(paragraphs: string[], available: number, makeId: (index: number) => string): StoryPage[] {
  const groups: string[][] = []
  let length = 0
  for (let rest of paragraphs) {
    while (rest.length) {
      if (!groups.length || length >= 7700 || groups.at(-1)!.length >= 75) { groups.push([]); length = 0 }
      if (groups.length > available) return []
      const room = 7900 - length
      if (length && rest.length > room) { length = 7900; continue }
      let end = Math.min(room, rest.length)
      if (end < rest.length) {
        const boundary = rest.lastIndexOf(' ', end)
        if (boundary > end - 200 && boundary > 0) end = boundary
        if (/[\uD800-\uDBFF]$/u.test(rest.slice(0, end))) end--
      }
      groups.at(-1)!.push(rest.slice(0, end))
      length += end + 1
      rest = rest.slice(end).trimStart()
    }
  }
  return toPages(groups, makeId)
}

function toPages(groups: string[][], makeId: (index: number) => string): StoryPage[] {
  return groups.map((group, index) => ({
    id: makeId(index), art: null, placement: index % 2 ? 'right' : 'left',
    doc: { type: 'doc', content: group.map(text => ({ type: 'paragraph', content: [{ type: 'text', text }] })) },
  }))
}
