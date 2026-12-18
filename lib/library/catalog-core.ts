import type { z } from 'zod'
import type { libraryCategory, libraryEdition, libraryWork } from '../../v0-cms.config'

export type Category = z.infer<typeof libraryCategory>
export type Edition = z.infer<typeof libraryEdition>
export type Work = z.infer<typeof libraryWork> & { id: string }
export type Tab = Category | 'all' | 'class' | 'shelf'
export type Query = { tab: Tab; q: string; classLevel: number | null; board: string; subject: string; language: string; format: string; level: string; page: number }
export type SearchParams = Record<string, string | string[] | undefined>

export const PAGE_SIZE = 24
export const BOOK_ID = /^[a-z0-9][a-z0-9-]{0,79}$/
export const TABS: { id: Tab; label: string }[] = [
  { id: 'all', label: 'All books' }, { id: 'class', label: 'For my class' }, { id: 'textbooks', label: 'Textbooks' },
  { id: 'stories', label: 'Stories' }, { id: 'reference', label: 'GK & Reference' },
  { id: 'classics', label: 'Classics & Nonfiction' }, { id: 'shelf', label: 'My Shelf' },
]
export const CATEGORY_LABELS: Record<Category, string> = { textbooks: 'Textbook', stories: 'Story', reference: 'GK & Reference', classics: 'Classic & Nonfiction' }
export const FORMATS = ['Online', 'PDF', 'EPUB', 'Scan']
export const LEVELS = { early: 'Early readers', middle: 'Middle readers', advanced: 'Advanced readers' } as const
export function workLevel(work: Work) { return work.level ?? (work.minClass < 6 ? 'early' : work.minClass < 9 ? 'middle' : 'advanced') }
const languageNames: Record<string, string> = { en: 'English', hi: 'हिन्दी · Hindi', bn: 'বাংলা · Bengali', ur: 'اردو · Urdu', af: 'Afrikaans' }
const languages = new Intl.DisplayNames(['en-IN'], { type: 'language' })

export function languageName(code: string) { return languageNames[code] ?? languages.of(code) ?? code }

const providerHosts: Record<string, readonly string[]> = {
  'Project Gutenberg': ['www.gutenberg.org'], HathiTrust: ['babel.hathitrust.org'], Gallica: ['gallica.bnf.fr'],
  Siyavula: ['www.siyavula.com'], NASA: ['science.nasa.gov', 'www.nasa.gov'], OpenStax: ['openstax.org'],
  'Global Digital Library': ['digitallibrary.io'], StoryWeaver: ['storyweaver.org.in'],
  'African Storybook': ['www.africanstorybook.org'], NIOS: ['nios.ac.in', 'www.nios.ac.in'],
  Wikijunior: ['en.wikibooks.org'],
}

export function isProviderEdition(edition: Edition) {
  try {
    if (!Object.hasOwn(providerHosts, edition.provider)) return false
    const url = new URL(edition.url)
    return url.protocol === 'https:' && !url.username && !url.password && !url.port &&
      url.pathname.length > 1 && providerHosts[edition.provider].includes(url.hostname)
  } catch { return false }
}

export function normalize(value: string) {
  return value.normalize('NFKC').toLocaleLowerCase('en-IN').normalize('NFD')
    .replace(/(\p{Script=Latin})\p{M}+/gu, '$1').normalize('NFC')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim()
}

const synonyms: Record<string, string> = {
  math: 'mathematics', maths: 'mathematics', ganit: 'mathematics', 'गणित': 'mathematics', 'গণিত': 'mathematics',
  vigyan: 'science', 'विज्ञान': 'science', 'বিজ্ঞান': 'science', science: 'science',
  'कहानी': 'story', 'গল্প': 'story', stories: 'story', kahani: 'story',
}
function tokens(text: string) { return normalize(text).split(' ').filter(Boolean).map(word => Object.hasOwn(synonyms, word) ? synonyms[word] : word) }

export function workTerms(work: Work) {
  const titles = [work.title, ...work.editions.map(edition => edition.title ?? '')]
  return [...new Set(tokens([titles.join(' '), work.author, work.subject, work.board, work.description, work.tags.join(' '), CATEGORY_LABELS[work.category]].join(' ')))].sort()
}

function param(input: SearchParams, name: string, max: number) {
  const value = input[name]
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

export function parseQuery(input: SearchParams): Query {
  const tab = param(input, 'tab', 20)
  const grade = param(input, 'grade', 3)
  const page = param(input, 'page', 5)
  return {
    tab: TABS.find(option => option.id === tab)?.id ?? 'all', q: param(input, 'q', 120),
    classLevel: /^(?:[1-9]|1[0-2])$/.test(grade) ? Number(grade) : null,
    board: param(input, 'board', 70), subject: param(input, 'subject', 70),
    language: param(input, 'lang', 3), format: param(input, 'format', 10), level: param(input, 'level', 10),
    page: /^[1-9]\d{0,4}$/.test(page) ? Number(page) : 1,
  }
}

export function libraryHref(query: Partial<Query> = {}) {
  const params = new URLSearchParams()
  if (query.tab && query.tab !== 'all') params.set('tab', query.tab)
  if (query.q) params.set('q', query.q)
  if (query.classLevel) params.set('grade', String(query.classLevel))
  if (query.board) params.set('board', query.board)
  if (query.subject) params.set('subject', query.subject)
  if (query.language) params.set('lang', query.language)
  if (query.format) params.set('format', query.format)
  if (query.level) params.set('level', query.level)
  if (query.page && query.page > 1) params.set('page', String(query.page))
  return `/student/library${params.size ? `?${params}` : ''}`
}

export function canRead(work: Work, studentClass: number) {
  return work.status === 'published' && studentClass >= work.minClass && work.editions.length > 0
}

export function bookHref(workId: string, query?: Partial<Query>) {
  const suffix = query ? libraryHref(query).slice('/student/library'.length) : ''
  return `/student/library/${workId}${suffix}`
}

export function createCatalog(input: (Work & { terms?: string[] })[], suppressed = new Set<string>()) {
  const works: Work[] = []
  const byId = new Map<string, Work>()
  const identities = new Set<string>()
  const sourceIds = new Set<string>()
  const titleFields = new Map<string, string>()
  const authorFields = new Map<string, string>()
  const postings = new Map<string, Set<number>>()

  for (const original of input) {
    if (!BOOK_ID.test(original.id) || original.status !== 'published' || [original.id, ...original.aliases].some(id => suppressed.has(id))) continue
    const ids = [original.id, ...original.aliases]
    if (ids.some(id => byId.has(id))) continue
    const editions = original.editions.filter(isProviderEdition)
    const sources = editions.map(e => `${e.provider}:${e.sourceId}`)
    const identity = `${normalize(original.title)}|${normalize(original.author)}`
    if (!editions.length || identities.has(identity) || sources.some(id => sourceIds.has(id))) continue
    const work = { ...original, editions }
    const slot = works.push(work) - 1
    ids.forEach(id => byId.set(id, work))
    sources.forEach(id => sourceIds.add(id))
    identities.add(identity)
    const titles = [work.title, ...editions.map(e => e.title ?? '')].filter(Boolean)
    titleFields.set(work.id, titles.map(normalize).join(' | '))
    authorFields.set(work.id, normalize(work.author))
    const words = original.terms && editions.length === original.editions.length ? original.terms : workTerms(work)
    for (const word of words) {
      const set = postings.get(word) ?? new Set<number>()
      set.add(slot)
      postings.set(word, set)
    }
  }
  return { works, byId, titleFields, authorFields, postings }
}
export type Catalog = ReturnType<typeof createCatalog>

export function editionMatches(edition: Edition, query: Pick<Query, 'language' | 'format'>) {
  return (!query.language || edition.language === query.language) && (!query.format || edition.format === query.format)
}

export function searchCatalog(catalog: Catalog, studentClass: number, query: Query, bookmarked = new Map<string, number>()) {
  const classMatch = /(?:^|\s)(?:class|grade)\s+(1[0-2]|[1-9])\b/i.exec(query.q)
  const requestedClass = query.classLevel ?? (classMatch ? Number(classMatch[1]) : null)
  const term = classMatch ? query.q.replace(classMatch[0], ' ') : query.q
  const phrase = normalize(term)
  const terms = [...new Set(tokens(term))].slice(0, 12)
  const eligible = catalog.works.filter(work => canRead(work, studentClass))
  let candidateSlots: Set<number> | undefined
  for (const word of terms) {
    const matches = new Set(catalog.postings.get(word) ?? [])
    if (word.length >= 3 && !matches.size) {
      for (const [key, slots] of catalog.postings) if (key.startsWith(word)) for (const slot of slots) matches.add(slot)
    }
    candidateSlots = candidateSlots ? new Set([...candidateSlots].filter(slot => matches.has(slot))) : matches
    if (!candidateSlots.size) break
  }
  const source = !candidateSlots ? eligible : [...candidateSlots].map(slot => catalog.works[slot]).filter(work => canRead(work, studentClass))
  const matches = source.filter(work => {
    if (query.tab === 'shelf' && !bookmarked.has(work.id)) return false
    if (query.tab === 'class' && work.classLevel !== studentClass) return false
    if (query.tab !== 'all' && query.tab !== 'class' && query.tab !== 'shelf' && work.category !== query.tab) return false
    return (!requestedClass || work.classLevel === requestedClass) && (!query.board || (work.board ?? 'Supplementary') === query.board) &&
      (!query.subject || work.subject === query.subject) && (!query.level || workLevel(work) === query.level) && work.editions.some(edition => editionMatches(edition, query))
  })
  function score(work: Work) {
    const titles = catalog.titleFields.get(work.id) ?? ''
    const author = catalog.authorFields.get(work.id) ?? ''
    const exact = titles.split(' | ').includes(phrase) || author === phrase
    const match = phrase && (titles.includes(phrase) || author.includes(phrase))
    return (phrase ? exact ? 150 : match ? 100 : 0 : 0) + (work.board && requestedClass ? 32 : 0) +
      (work.classLevel === studentClass ? 16 : 0) + (work.featured ? 8 : 0) - (work.historical && !phrase ? 2 : 0)
  }
  matches.sort((a, b) => query.tab === 'shelf' && !phrase ? (bookmarked.get(a.id) ?? 0) - (bookmarked.get(b.id) ?? 0) :
    score(b) - score(a) || a.title.localeCompare(b.title, 'en-IN'))
  const pageCount = Math.max(1, Math.ceil(matches.length / PAGE_SIZE))
  const page = Math.min(query.page, pageCount)
  return { works: matches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), total: matches.length, page, pageCount, eligible }
}
