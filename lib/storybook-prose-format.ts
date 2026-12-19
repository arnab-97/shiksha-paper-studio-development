import { z } from 'zod'
import { documentSchema, type StoryDocument, type StoryPage } from './storybook-schema'

export const proseRanges = [[100, 150], [250, 350], [500, 650], [800, 900], [1200, 1500], [1800, 2000], [1, 99]] as const
export const MAX_PROSE_CHARS = 30_000
export const defaultReadingLevel = 'Upper primary'
export const readingLevels = ['Early reader', defaultReadingLevel, 'Middle school', 'Secondary school'] as const
const words = new Intl.Segmenter(undefined, { granularity: 'word' })
export const proseRangeLabel = (range: readonly [number, number]) => `${range[0]}–${range[1]} words`
export const proseInput = z.strictObject({
  idea: z.string().trim().min(1).max(1500),
  language: z.string().trim().max(55),
  tone: z.string().trim().max(70),
  range: z.number().int().min(0).max(proseRanges.length - 1),
  readingLevel: z.enum(readingLevels).optional(),
  lengthExplicit: z.boolean().optional(),
})
const briefLine = z.string().trim().min(1).max(240)
export const proseBrief = z.strictObject({
  language: z.string().trim().min(1).max(55),
  format: z.string().trim().min(1).max(100),
  tone: z.string().trim().min(1).max(70),
  pointOfView: z.string().trim().min(1).max(100),
  readingLevel: z.string().trim().min(1).max(100),
  range: z.number().int().min(0).max(proseRanges.length - 1),
  mustKeep: z.array(briefLine).max(12),
  exclusions: z.array(briefLine).max(8),
  beats: z.array(briefLine).min(1).max(7),
})
export type ProseBrief = z.infer<typeof proseBrief>
export const proseReasons = ['credits', 'provider-limit', 'paused', 'short', 'empty', 'safety', 'unavailable', 'unfinished'] as const
export type ProseInput = z.infer<typeof proseInput>
export type ProseReason = typeof proseReasons[number]
export type ProseDraft = {
  id: string
  input: ProseInput
  text: string
  count: number
  range?: number
  state: 'writing' | 'paused' | 'ready' | 'added'
  reason: ProseReason | null
}
export type ProseEvent = { draft: ProseDraft } | { phase: 'preparing' | 'writing' | 'checking' } | { error: string }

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

export function lastProseBreak(text: string, after: number, lineBased = false) {
  const pending = text.slice(after)
  const breaks = pending.matchAll(lineBased ? /\n+/gu : /(?:[.!?।॥。！？][”’"'»）)]*\s+|\n{2,})/gu)
  let end = after
  for (const match of breaks) end = after + match.index + match[0].length
  return end
}

export function appendProse(saved: string, continuation: string) {
  const next = continuation.replace(/\r\n?/gu, '\n').trimStart()
  if (!next || !saved) return saved + next
  const prefix = saved.trim()
  if (prefix.startsWith(next)) return saved
  const opening = prefix.split(/\n\n/u)[0]
  const repeatedOpening = next.startsWith(prefix) ? prefix.length : opening.length >= 24 && next.startsWith(`${opening}\n`) ? opening.length : 0
  let overlap = 0
  for (let size = Math.min(prefix.length, next.length, 800); size >= 24; size--) {
    if (prefix.endsWith(next.slice(0, size))) { overlap = size; break }
  }
  const tail = next.slice(Math.max(overlap, repeatedOpening)).trimStart()
  return tail ? `${saved}${saved.endsWith('\n\n') ? '' : saved.endsWith('\n') ? '\n' : '\n\n'}${tail}` : saved
}

export function isLineBasedProse(format: string) {
  return /\b(?:poem|verse|poetry|haiku|diary|journal|comic|script|letter|lyrics|stanza)s?\b/i.test(format)
}

export function hasProseEnding(text: string, format: string) {
  const ending = text.trimEnd()
  if (!ending || /(?:[,;:，、：]|\.{3}|…)$/u.test(ending)) return false
  return isLineBasedProse(format) || !/\b(?:prose|story|folktale|narrative)\b/i.test(format) || /[.!?।॥。！？][”’"'»）)\]]*$/u.test(ending)
}

function proseDocument(text: string, compact: boolean): StoryDocument {
  type Inline = NonNullable<Extract<StoryDocument['content'][number], { type: 'paragraph' }>['content']>
  const content: StoryDocument['content'] = []
  const paragraph = (lines: string[]) => {
    const inline = lines.flatMap<Inline[number]>((line, i) => [
      ...(i ? [{ type: 'hardBreak' } as const] : []),
      ...(line ? [{ type: 'text', text: line } as const] : []),
    ])
    content.push(inline.length ? { type: 'paragraph', content: inline } : { type: 'paragraph' })
  }
  if (compact) {
    const lines = text.split('\n')
    for (let i = 0; i < lines.length; i += 70) paragraph(lines.slice(i, i + 70))
  } else {
    for (const [index, block] of text.split('\n\n').entries()) {
      if (index) content.push({ type: 'paragraph' })
      paragraph(block.split('\n'))
    }
  }
  return { type: 'doc', content }
}

export function storyProsePages(text: string, available: number, makeId: (index: number) => string): StoryPage[] {
  const source = text.replace(/\r\n?/gu, '\n')
  if (!source.trim() || available < 1 || source.length > MAX_PROSE_CHARS) return []
  const safeEnd = (value: string, end: number) => /[\uD800-\uDBFF]$/u.test(value.slice(0, end)) ? end - 1 : end
  const pack = (target: number, preferBreaks: boolean, compact = false) => {
    const documents: StoryDocument[] = []
    let rest = source
    while (rest && documents.length < available) {
      let low = 1, high = Math.min(target, rest.length), end = 0
      while (low <= high) {
        const mid = Math.floor((low + high) / 2)
        if (documentSchema.safeParse(proseDocument(rest.slice(0, mid), compact)).success) { end = mid; low = mid + 1 }
        else high = mid - 1
      }
      if (preferBreaks && end < rest.length) {
        const block = rest.lastIndexOf('\n\n', end - 2) + 2
        const word = rest.lastIndexOf(' ', end - 1) + 1
        if (block > end * .67) end = block
        else if (word > end - 80) end = word
      }
      end = safeEnd(rest, end)
      if (!end) return []
      const doc = proseDocument(rest.slice(0, end), compact)
      if (!documentSchema.safeParse(doc).success) return []
      documents.push(doc)
      rest = rest.slice(end)
    }
    return rest ? [] : documents
  }
  const preferred = pack(Math.min(7900, Math.max(900, Math.ceil(source.length / available) + 240)), true)
  const documents = preferred.length ? preferred : pack(8000, false, true)
  return documents.map((doc, index) => ({ id: makeId(index), art: null, placement: index % 2 ? 'right' : 'left', doc }))
}
