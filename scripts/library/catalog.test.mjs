import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createCms } from 'v0-cms'
import config, { librarySnapshot } from '../../v0-cms.config.ts'
import { BOARDS, libraryHref, createCatalog, searchCatalog, parseQuery, canRead, workTerms } from '../../lib/library/catalog-core.ts'
import { indexReaders, selectChapter } from '../../lib/library/reader.ts'

const seed = (id, overrides = {}) => ({
  id, title: `Algebra ${id}`, author: 'Test Author', description: 'Exercises in Algebra', minClass: 7, classLevel: 7,
  subject: 'Mathematics', category: 'textbooks', board: 'NCERT', tags: [], status: 'published', historical: false, featured: false, aliases: [],
  editions: [{ provider: 'NCERT', sourceId: id, url: `https://ncert.nic.in/${id}`, readerId: id, language: 'en', format: 'Online', license: 'Test license', credit: 'Test credit', access: 'full-free-in', checkedOn: '2026-12-18' }], ...overrides,
})
const copies = (...ids) => new Map(ids.map(id => [id, { workId: id }]))

test('counts only curated English books with complete in-site readers', async () => {
  const cms = createCms({ config })
  const [books, readerEntries] = await Promise.all([cms.getEntries('library-books'), cms.getEntries('library-readers')])
  const readers = indexReaders(readerEntries)
  const catalog = createCatalog(books.map(entry => ({ ...entry.data, id: entry.slug })), readers)
  assert.deepEqual(catalog.works.map(work => work.id).sort(), ['peter-rabbit', 'the-time-machine', 'wonderful-wizard-of-oz'])
  assert.ok(catalog.works.every(work => work.editions.every(edition => edition.language === 'en')))
  assert.equal(searchCatalog(catalog, 1, parseQuery({})).total, 1)
  assert.equal(searchCatalog(catalog, 12, parseQuery({ tab: 'textbooks' })).total, 0)
  assert.equal(readers.get('wonderful-wizard-of-oz').chapters.length, 26)
  assert.equal(readers.get('the-time-machine').chapters.length, 17)
  assert.match(readers.get('peter-rabbit').chapters[0].paragraphs.at(-2), /blackberries for supper/)
})

test('filters reject drafts, suppressed titles, invalid sources and duplicate works', () => {
  const approved = seed('approved', { aliases: ['old'] })
  const catalog = createCatalog([approved, seed('copy', { title: approved.title }), seed('outside', { editions: [{ ...seed('outside').editions[0], url: 'https://outside.test/read' }] }), seed('draft', { status: 'draft' }), seed('withdrawn')], copies('approved', 'copy', 'outside', 'draft', 'withdrawn'), new Set(['withdrawn']))
  assert.deepEqual(catalog.works.map(work => work.id), ['approved'])
  assert.equal(catalog.byId.get('old')?.id, 'approved')
  assert.equal(createCatalog([approved], copies('approved'), new Set(['old'])).works.length, 0)
  assert.equal(canRead(catalog.byId.get('old'), 6), false)
  assert.equal(searchCatalog(catalog, 6, parseQuery({ grade: '7' })).total, 0)
  assert.equal(searchCatalog(catalog, 6, parseQuery({ tab: 'shelf' }), new Map([['approved', 0]])).total, 0)
})

test('enforces NCERT and CBSE, English and reviewed in-site availability across catalog entry points', () => {
  const base = seed('maths')
  const hindi = { ...base.editions[0], title: 'Excluded edition keyword', language: 'hi' }
  const catalog = createCatalog([
    { ...base, editions: [hindi, ...base.editions], terms: ['excluded'] },
    seed('foreign-board', { board: 'NIOS' }), seed('untagged', { board: undefined }),
    seed('second', { board: 'CBSE' }), seed('foreign-language', { editions: [{ ...hindi, readerId: 'foreign-language' }] }),
    seed('not-hosted', { editions: [{ ...seed('not-hosted').editions[0], readerId: undefined }] }),
    seed('wrong-copy', { editions: [{ ...base.editions[0], readerId: 'maths' }] }), seed('missing-copy'),
  ], copies('maths', 'foreign-board', 'untagged', 'second', 'foreign-language', 'not-hosted'))
  assert.deepEqual(BOARDS, ['NCERT', 'CBSE'])
  assert.deepEqual(catalog.works.map(work => work.id), ['maths', 'second'])
  assert.deepEqual(catalog.byId.get('maths').editions.map(edition => edition.language), ['en'])
  assert.equal(catalog.byId.has('wrong-copy'), false)
  for (const q of ['maths', 'ganit', 'गणित', 'গণিত', 'Class 7 maths']) assert.equal(searchCatalog(catalog, 7, parseQuery({ q, board: 'ncert' })).total, 1, q)
  assert.equal(searchCatalog(catalog, 7, parseQuery({ q: 'excluded' })).total, 0)
  assert.deepEqual(searchCatalog(catalog, 7, parseQuery({ board: 'CBSE' })).works.map(work => work.id), ['second'])
  assert.equal(parseQuery({ board: 'NIOS' }).board, '')
  assert.equal(libraryHref(parseQuery({ q: 'গণিত', page: '2', tab: 'textbooks', lang: 'hi', format: 'PDF' })), '/student/library?tab=textbooks&q=%E0%A6%97%E0%A6%A3%E0%A6%BF%E0%A6%A4&page=2')
})

test('chapter selection is bounded and unpublished or empty copies do not qualify', () => {
  const entry = { slug: 'example', data: { workId: 'example', status: 'published' }, body: '\n## First\n\nA paragraph.\n\n## Last\n\nText.' }
  const chapters = indexReaders([entry]).get('example').chapters
  assert.deepEqual(chapters.map(item => item.title), ['First', 'Last'])
  for (const invalid of [undefined, ['1', '2'], '-1', '0', '1.5', '123456']) assert.equal(selectChapter(invalid, chapters.length), 1)
  assert.equal(selectChapter('8', chapters.length), 2)
  assert.equal(indexReaders([{ ...entry, body: '## Heading without text' }]).size, 0)
  assert.equal(indexReaders([{ ...entry, data: { ...entry.data, status: 'draft' } }]).size, 0)
})

test('25,000 reviewed test records stay below the published metadata budget and return one page', () => {
  const input = Array.from({ length: 25_000 }, (_, i) => { const work = seed(`fixture-${i + 1}`); return { ...work, terms: workTerms(work) } })
  const snapshot = librarySnapshot.parse({ version: 1, works: input })
  const bytes = Buffer.byteLength(JSON.stringify(snapshot))
  assert.ok(bytes < 30_000_000)
  const start = performance.now()
  const catalog = createCatalog(snapshot.works, copies(...input.map(work => work.id)))
  const indexedMs = Math.round(performance.now() - start)
  const searchStart = performance.now()
  const set = searchCatalog(catalog, 7, parseQuery({ q: 'Class 7 algebra', page: '2' }))
  const searchMs = Math.round(performance.now() - searchStart)
  assert.equal(set.total, 25_000)
  assert.equal(set.works.length, 24)
  assert.equal(set.page, 2)
  console.log(JSON.stringify({ syntheticBooks: set.total, bytes, indexedMs, searchMs }))
})
