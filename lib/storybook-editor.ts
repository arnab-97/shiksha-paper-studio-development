import { getSchema } from '@tiptap/core'
import { StarterKit } from '@tiptap/starter-kit'
import { Node, type Mark } from '@tiptap/pm/model'
import type { Transaction } from '@tiptap/pm/state'
import type { StoryDocument } from './storybook-schema'

export const storyExtensions = [StarterKit.configure({ heading: { levels: [2, 3] }, link: false, code: false, codeBlock: false, horizontalRule: false, strike: false, trailingNode: false })]
const schema = getSchema(storyExtensions)
export function storyNode(doc: StoryDocument) {
  const node = Node.fromJSON(schema, doc)
  node.check()
  return node
}

export function capturePassage(doc: Node, from: number, to: number) {
  if (from < 1 || to <= from || to > doc.content.size || to - from > 1800) return null
  if (!doc.resolve(from).parent.isTextblock || !doc.resolve(to).parent.isTextblock) return null
  const ranges: { from: number; to: number; text: string; marks: readonly Mark[] }[] = []
  let unsupported = false
  doc.nodesBetween(from, to, (node, position) => {
    if (!node.isTextblock) return
    const start = Math.max(from, position + 1)
    const end = Math.min(to, position + 1 + node.content.size)
    if (start >= end) return false
    const fragment = node.content.cut(start - position - 1, end - position - 1)
    let text = ''
    let marks: readonly Mark[] | undefined
    fragment.forEach(part => {
      if (!part.isText) { unsupported = true; return }
      text += part.text ?? ''
      marks = marks ? marks.filter(mark => mark.isInSet(part.marks)) : part.marks
    })
    if (text.trim()) ranges.push({ from: start, to: end, text, marks: marks ?? [] })
    return false
  })
  if (unsupported || !ranges.length || ranges.length > 6) return null
  return { ranges, slice: JSON.stringify(doc.slice(from, to).toJSON()) }
}

export function applyPassage(tr: Transaction, from: number, to: number, originalSlice: string, replacement: string[]) {
  const passage = capturePassage(tr.doc, from, to)
  if (!passage || passage.slice !== originalSlice || passage.ranges.length !== replacement.length) return null
  for (let index = passage.ranges.length - 1; index >= 0; index--) {
    const range = passage.ranges[index]
    const text = replacement[index]
    if (!text.trim() || text.length > 1800 || /[\r\n]/.test(text)) return null
    tr.replaceWith(range.from, range.to, tr.doc.type.schema.text(text, range.marks))
  }
  return tr
}
