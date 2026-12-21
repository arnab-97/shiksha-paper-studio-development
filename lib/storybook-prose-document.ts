import { plainText, type StoryDocument } from './storybook-schema'

type Block = Extract<StoryDocument['content'][number], { type: 'paragraph' | 'heading' }>
type Inline = NonNullable<Block['content']>[number]
type Mark = NonNullable<Inline['marks']>[number]['type']
const styles: Record<string, { close: string; marks: Mark[] }> = {
  '***': { close: '***', marks: ['bold', 'italic'] }, '___': { close: '___', marks: ['bold', 'italic'] },
  '**': { close: '**', marks: ['bold'] }, '__': { close: '__', marks: ['bold'] },
  '*': { close: '*', marks: ['italic'] }, '_': { close: '_', marks: ['italic'] },
  '<u>': { close: '</u>', marks: ['underline'] }, '++': { close: '++', marks: ['underline'] },
}

function inlineText(text: string, inherited: Mark[] = [], depth = 0): Inline[] {
  const nodes: Inline[] = []
  let pending = ''
  const flush = () => {
    if (pending) nodes.push({ type: 'text', text: pending, ...(inherited.length ? { marks: inherited.map(type => ({ type })) } : {}) })
    pending = ''
  }
  const openers = /\\([*_+\\])|\*{1,3}|_{1,3}|\+\+|<u>/gi
  let offset = 0
  for (let match = openers.exec(text); match && depth < 4; match = openers.exec(text)) {
    pending += text.slice(offset, match.index)
    const marker = match[0]
    const start = match.index + marker.length
    offset = start
    if (match[1]) { pending += match[1]; continue }
    const { close, marks } = styles[marker.toLowerCase()]
    const word = /[\p{L}\p{N}]/u
    const literal = /\s/u.test(text[start] ?? ' ') || (marker.startsWith('_') && word.test(text[match.index - 1] ?? ''))
    const source = marker.length === 3 && marker.startsWith('<') ? text.toLowerCase() : text
    let end = literal ? -1 : source.indexOf(close, start)
    while (end >= 0 && (end === start || /\s/u.test(text[end - 1]) || text[end - 1] === '\\' || (marker.startsWith('_') && word.test(text[end + close.length] ?? '')) || (marker === '*' && (text[end + 1] === '*' || text[end - 1] === '*')))) end = source.indexOf(close, end + close.length)
    if (end === -1) { pending += marker; continue }
    flush()
    nodes.push(...inlineText(text.slice(start, end), [...new Set([...inherited, ...marks])], depth + 1))
    openers.lastIndex = offset = end + close.length
  }
  pending += text.slice(offset)
  flush()
  return nodes
}

export function formatProseDocument(text: string): { type: 'doc'; content: Block[] } {
  const content: Block[] = []
  for (const [index, paragraph] of text.replace(/\r\n?/gu, '\n').split('\n\n').entries()) {
    if (index) content.push({ type: 'paragraph' })
    let lines: Inline[] = []
    let hasLine = false
    const flush = () => { if (hasLine) content.push({ type: 'paragraph', content: lines }); lines = []; hasLine = false }
    for (const line of paragraph.split('\n')) {
      const heading = /^(#{1,6})[ \t]+(.+)$/u.exec(line)
      if (heading) {
        flush()
        content.push({ type: 'heading', attrs: { level: heading[1].length <= 2 ? 2 : 3 }, content: inlineText(heading[2]) })
      } else {
        if (hasLine) lines.push({ type: 'hardBreak' })
        lines.push(...inlineText(line))
        hasLine = true
      }
    }
    flush()
  }
  return { type: 'doc', content }
}

export function indexProse(text: string) {
  const doc = formatProseDocument(text)
  let position = 0
  const blocks = doc.content.map(block => {
    const start = position
    const runs = (block.content ?? []).map(node => {
      const from = position
      position += node.type === 'text' ? node.text.length : 1
      return { node, from, to: position }
    })
    return { block, start, end: position++, runs }
  })
  return {
    doc,
    text: plainText(doc),
    slice(start: number, end: number, compact: boolean): StoryDocument {
      const content: Block[] = []
      for (const entry of blocks) {
        if (entry.end < start) continue
        if (entry.start > end) break
        const runs = entry.runs.flatMap<Inline>(({ node, from, to }) => {
          if (from >= end || to <= start) return []
          return [node.type === 'text' ? { ...node, text: node.text.slice(Math.max(0, start - from), end - from) } : node]
        })
        const previous = content.at(-1)
        if (compact && previous?.type === 'paragraph' && entry.block.type === 'paragraph' && (previous.content?.length ?? 0) + runs.length < 160) {
          previous.content = [...(previous.content ?? []), { type: 'hardBreak' }, ...runs]
        } else {
          content.push(runs.length ? { ...entry.block, content: runs } : { type: 'paragraph' })
        }
      }
      return { type: 'doc', content }
    },
  }
}
