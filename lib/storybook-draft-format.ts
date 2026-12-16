import { z } from 'zod'
import { blankPage, pageSchema, type StoryBrief } from './storybook-schema'

const segment = z.strictObject({ text: z.string().min(1).max(2400).refine(text => !/<\/?[a-z][^>]*>|[\r\n]/iu.test(text)), emphasis: z.enum(['bold', 'italic']).optional() })
const block = z.strictObject({ kind: z.enum(['paragraph', 'heading', 'quote']), segments: z.array(segment).min(1).max(16) })
const prose = z.strictObject({ blocks: z.array(block).min(2).max(6), continuity: z.string().trim().min(1).max(650) })
export const draftEnvelope = z.strictObject({ pages: z.array(z.unknown()).min(1).max(2) })
export const draftProsePrompt = `Write real, consecutive picture-book scenes, not captions or summaries. In English aim for 100–160 words per page; use comparable substance in the approved language. Write 2–4 short prose paragraphs per page, with specific actions, sensory details and dialogue only where natural. Carry forward established facts and unresolved threads without repeating scenes or padding; resolve the promised ending on the final page. Use the numbered beats and total to pace the arc. Return {"pages":[{"blocks":[{"kind":"paragraph","segments":[{"text":"scene text"}]}],"continuity":"new facts or unresolved threads at this page's end"}]}. Each page can include one short scene heading and a short quote where appropriate. Optional segment emphasis is "bold" or "italic"; use it sparingly. No HTML, markup or extra pages. The continuity note is private and must not repeat the whole page.`

export function parseDraftPage(raw: unknown, id: string, index: number, language: string) {
  const parsed = prose.safeParse(raw)
  if (!parsed.success) return null
  const { blocks, continuity } = parsed.data
  const paragraphs = blocks.filter(item => item.kind === 'paragraph')
  if (paragraphs.length < 2 || paragraphs.length > 4 || blocks.filter(item => item.kind === 'heading').length > 1 || blocks.filter(item => item.kind === 'quote').length > 1) return null
  const paragraphsText = paragraphs.map(item => item.segments.map(part => part.text).join('').trim())
  const text = paragraphsText.join(' ')
  const chars = [...text.matchAll(/\p{L}/gu)].length
  const compact = text.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}\p{Script=Khmer}\p{Script=Lao}\p{Script=Myanmar}]/gu)?.length ?? 0
  const words = text.match(/\p{L}[\p{L}\p{M}'’]*/gu)?.length ?? 0
  const english = /\benglish\b|^en(?:-\w+)?$/iu.test(language)
  if (new Set(paragraphsText).size !== paragraphsText.length || paragraphsText.some(part => part.length < 24) || (compact > chars / 2 ? chars < 120 : words < (english ? 85 : 65))) return null
  const page = pageSchema.safeParse({ ...blankPage(id), placement: (['top', 'left', 'right'] as const)[index % 3], doc: { type: 'doc', content: blocks.map(({ kind, segments }) => {
    const content = segments.map(({ text, emphasis }) => ({ type: 'text', text, ...(emphasis ? { marks: [{ type: emphasis }] } : {}) }))
    if (kind === 'heading') return { type: 'heading', attrs: { level: 2 }, content }
    if (kind === 'quote') return { type: 'blockquote', content: [{ type: 'paragraph', content }] }
    return { type: 'paragraph', content }
  }) } })
  return page.success ? { page: page.data, continuity } : null
}

export function draftMaterial(brief: StoryBrief, indices: number[], notes: string[], previousEnding: string) {
  const { scenes, ...guide } = brief
  const first = indices[0]
  return { guide, total: scenes.length, previousBeats: scenes.slice(0, first).map(({ beat }) => beat), continuity: notes.slice(-5), previousEnding: previousEnding.slice(-950), pages: indices.map(index => ({ page: index + 1, ...scenes[index] })) }
}
