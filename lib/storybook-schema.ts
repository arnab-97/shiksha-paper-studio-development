import { z } from 'zod'

export const uuid = z.uuid()
export const MAX_PAGES = 12
export const pageCounts = Array.from({ length: MAX_PAGES - 3 }, (_, index) => index + 4)
export const placementSchema = z.enum(['top', 'left', 'right'])
export const typographySchema = z.enum(['classic', 'easy'])
export const creditLimitSchema = z.number().int().min(0).max(100)
export const creditUsageSchema = z.object({ textLimit: creditLimitSchema, imageLimit: creditLimitSchema, textUsed: z.number().int().nonnegative(), imageUsed: z.number().int().nonnegative(), overridden: z.boolean() })
export type CreditUsage = z.infer<typeof creditUsageSchema>
const note = z.string().trim().min(1).max(420)
export const titleSchema = z.string().trim().min(1).max(100)
const mark = z.strictObject({ type: z.enum(['bold', 'italic', 'underline']) })
const inline = z.union([
  z.strictObject({ type: z.literal('text'), text: z.string().min(1).max(8000), marks: z.array(mark).max(3).optional() }),
  z.strictObject({ type: z.literal('hardBreak'), marks: z.array(mark).max(3).optional() }),
])
const paragraph = z.strictObject({ type: z.literal('paragraph'), content: z.array(inline).max(160).optional() })
const heading = z.strictObject({ type: z.literal('heading'), attrs: z.strictObject({ level: z.union([z.literal(2), z.literal(3)]) }), content: z.array(inline).max(160).optional() })
const quote = z.strictObject({ type: z.literal('blockquote'), content: z.array(z.union([paragraph, heading])).min(1).max(40) })
const listItem = z.strictObject({ type: z.literal('listItem'), content: z.array(z.union([paragraph, heading, quote])).min(1).max(40) })
const list = z.union([
  z.strictObject({ type: z.literal('bulletList'), content: z.array(listItem).min(1).max(60) }),
  z.strictObject({ type: z.literal('orderedList'), attrs: z.strictObject({ start: z.number().int().min(1).max(9999), type: z.null().optional() }).optional(), content: z.array(listItem).min(1).max(60) }),
])
export const documentSchema = z.strictObject({ type: z.literal('doc'), content: z.array(z.union([paragraph, heading, quote, list])).min(1).max(80) })
  .refine(doc => JSON.stringify(doc).length <= 25_000 && plainText(doc).length <= 8_000, 'This page is too long.')
export const artSchema = z.strictObject({ id: uuid, alt: z.string().trim().min(1).max(240) })
export const pageSchema = z.strictObject({ id: uuid, doc: documentSchema, art: artSchema.nullable(), placement: placementSchema.optional() })
export const pagesSchema = z.array(pageSchema).max(MAX_PAGES).refine(pages => new Set(pages.map(page => page.id)).size === pages.length).refine(pages => pages.reduce((total, page) => total + plainText(page.doc).length, 0) <= 32_000, 'Keep the full book under 32,000 characters.')
export const guideInput = z.strictObject({ idea: z.string().trim().min(5).max(1500), language: z.string().trim().max(55), tone: z.string().trim().max(70), style: z.string().trim().max(100), count: z.number().int().min(4).max(MAX_PAGES) })
export const briefSchema = z.strictObject({ language: z.string().trim().min(1).max(55), tone: z.string().trim().min(1).max(70).optional(), premise: note, characters: z.array(note).min(1).max(6), setting: note, beginning: note, middle: note, ending: note, style: note, cover: note, scenes: z.array(z.strictObject({ beat: note, art: note })).min(4).max(MAX_PAGES) })
export const snapshotSchema = z.strictObject({ title: titleSchema, byline: z.string().min(1).max(100), pages: pagesSchema.min(1), cover: artSchema.nullable(), typography: typographySchema.optional() })
export type StoryDocument = z.infer<typeof documentSchema>
export type StoryPage = z.infer<typeof pageSchema>
export type Art = z.infer<typeof artSchema>
export type StoryBrief = z.infer<typeof briefSchema>
export type StorySnapshot = z.infer<typeof snapshotSchema>
export type StoryMode = 'manual' | 'guided'
export type StoryBook = { id: string; title: string; mode: StoryMode; pages: StoryPage[]; cover: Art | null; typography: z.infer<typeof typographySchema>; revision: number; storyboard: StoryBrief | null; brief_id: string | null; approved_brief_id: string | null; published_id: string | null; hidden: boolean }
export function blankPage(id: string): StoryPage { return { id, doc: { type: 'doc', content: [{ type: 'paragraph' }] }, art: null } }
export function illustrationPrompt(book: StoryBook, { target, direction, scene }: { target: string; direction: string; scene?: number }) {
  const pageIndex = book.pages.findIndex(page => page.id === target)
  const guide = target === 'preview' || (book.brief_id && book.brief_id === book.approved_brief_id) ? book.storyboard : null
  const sceneIndex = target === 'cover' ? undefined : pageIndex >= 0 ? pageIndex : scene
  const beat = sceneIndex === undefined ? undefined : guide?.scenes[sceneIndex]
  const pageText = pageIndex >= 0 ? plainText(book.pages[pageIndex].doc).trim() : ''
  const excerpt = pageText.length > 360 ? `${pageText.slice(0, 175).replace(/[\uD800-\uDBFF]$/u, '')}\n[…]\n${pageText.slice(-175).replace(/^[\uDC00-\uDFFF]/u, '')}` : pageText
  const clip = (text: string, max: number) => text.trim().slice(0, max).replace(/[\uD800-\uDBFF]$/u, '').trimEnd()
  const field = (label: string, value: string | undefined, max: number) => value?.trim() ? `${label}: ${clip(value, max)}` : ''
  const coverExcerpt = target === 'cover' && !guide ? plainText(book.pages.find(page => plainText(page.doc).trim())?.doc ?? {}) : ''
  const characters = guide?.characters.map(character => clip(character, Math.floor(260 / guide.characters.length))).join('; ')
  return [field('Student direction', direction, 450), field('Page excerpt', excerpt, 360), field('Scene action', beat?.beat, 130),
    field('Visual style', guide?.style, 90), field('Recurring character designs', characters, 270),
    field('Storyboard art', beat?.art ?? (sceneIndex === undefined ? guide?.cover : undefined), 130),
    field('Story opening', coverExcerpt, 500), field('Setting', guide?.setting, 70),
  ].filter(Boolean).join('\n')
}
export function appendedDraftPages(base: StoryBook, latest: StoryBook) {
  if (latest.revision <= base.revision || !latest.approved_brief_id || latest.brief_id !== base.brief_id || latest.approved_brief_id !== latest.brief_id || latest.title !== base.title || latest.typography !== base.typography || latest.published_id !== base.published_id || latest.hidden !== base.hidden || JSON.stringify(latest.cover) !== JSON.stringify(base.cover)) return []
  if (!base.pages.every((page, index) => JSON.stringify(page) === JSON.stringify(latest.pages[index]))) return []
  return latest.pages.slice(base.pages.length)
}
export function plainText(node: { type?: string; text?: string; content?: readonly unknown[] }): string {
  if (node.text !== undefined) return node.text
  if (node.type === 'hardBreak') return '\n'
  const separator = node.type === 'paragraph' || node.type === 'heading' ? '' : '\n'
  return node.content?.map(child => plainText(child as Parameters<typeof plainText>[0])).join(separator) ?? ''
}
export function bookByline(name: string) {
  const [first, ...rest] = name.trim().split(/\s+/u)
  const initial = rest.at(-1)?.match(/\p{L}/u)?.[0]
  return `${first?.slice(0, 80) || 'Student author'}${initial ? ` ${initial.toUpperCase()}.` : ''}`
}
export const reportReasons = { safety: 'Unsafe content', personal_information: 'Personal information', other: 'Something else' } as const
