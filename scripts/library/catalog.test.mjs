import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createCms } from 'v0-cms'
import config, { librarySnapshot } from '../../v0-cms.config.ts'
import { libraryHref, createCatalog, searchCatalog, parseQuery, canRead, workTerms } from '../../lib/library/catalog-core.ts'

const seed = (id, overrides = {}) => ({
  id, title: `Algebra ${id}`, author: 'Test Author', description: 'Exercises in Algebra', minClass: 7, classLevel: 7,
  subject: 'Mathematics', category: 'textbooks', tags: [], edition: null, status: 'published', historical: false, featured: false, aliases: [],
  editions: [{ provider: 'Siyavula', sourceId: id, url: `https://www.siyavula.com/read/${id}`, title: 'बीजगणित গণিত', language: 'en', format: 'Online', license: 'Test license', credit: 'Test credit', access: 'full-free-in', checkedOn: '2026-12-18' }], ...overrides,
})

test('curated titles parse, resolve uniquely, and count only eligible works', async () => {
  const entries = await createCms({ config }).getEntries('library-books')
  const catalog = createCatalog(entries.map(entry => ({ ...entry.data, id: entry.slug })))
  assert.ok(catalog.works.length >= 8)
  assert.equal(catalog.works.length, entries.length)
  assert.equal(catalog.byId.get('peter-rabbit')?.category, 'stories')
  assert.ok(searchCatalog(catalog, 1, parseQuery({})).eligible.every(book => book.minClass === 1))
})

test('filters reject drafts, suppressed titles, foreign domains and duplicates', () => {
  const reviewed = seed('approved', { aliases: ['old'] })
  const catalog = createCatalog([reviewed, seed('copy', { title: reviewed.title }), seed('other-source', { editions: reviewed.editions }), seed('draft', { status: 'draft' }), seed('withdrawn'), seed('outside', { editions: [{ ...reviewed.editions[0], url: 'https://outside.test/read' }] })], new Set(['withdrawn']))
  assert.deepEqual(catalog.works.map(work => work.id), ['approved'])
  assert.equal(catalog.byId.get('old')?.id, 'approved')
  assert.equal(createCatalog([reviewed], new Set(['old'])).works.length, 0)
  assert.equal(canRead(catalog.byId.get('old'), 6), false)
  assert.equal(searchCatalog(catalog, 6, parseQuery({ grade: '7' })).total, 0)
  assert.equal(searchCatalog(catalog, 6, parseQuery({ tab: 'shelf' }), new Map([['approved', 0]])).total, 0)
})

test('native scripts, class terms, transliteration and paired edition filters', () => {
  const base = seed('maths')
  const catalog = createCatalog([{ ...base, editions: [...base.editions, { ...base.editions[0], language: 'hi', format: 'PDF' }, { ...base.editions[0], language: 'bn', format: 'Scan' }] }])
  for (const q of ['maths', 'ganit', 'गणित', 'গণিত', 'बीजगणित', 'Class 7 maths']) assert.equal(searchCatalog(catalog, 7, parseQuery({ q })).total, 1, q)
  assert.equal(searchCatalog(catalog, 7, parseQuery({ q: 'constructor' })).total, 0)
  assert.equal(searchCatalog(catalog, 7, parseQuery({ lang: 'hi', format: 'Scan' })).total, 0)
  assert.equal(searchCatalog(catalog, 7, parseQuery({ lang: 'hi', format: 'PDF', level: 'middle' })).total, 1)
  assert.equal(libraryHref(parseQuery({ q: 'গণিত', page: '2', tab: 'textbooks' })), '/student/library?tab=textbooks&q=%E0%A6%97%E0%A6%A3%E0%A6%BF%E0%A6%A4&page=2')
})

test('25,000 reviewed test records stay below the published metadata budget and return one page', () => {
  const input = Array.from({ length: 25_000 }, (_, i) => { const work = seed(`fixture-${i + 1}`); return { ...work, terms: workTerms(work) } })
  const snapshot = librarySnapshot.parse({ version: 1, works: input })
  const bytes = Buffer.byteLength(JSON.stringify(snapshot))
  assert.ok(bytes < 30_000_000)
  const start = performance.now()
  const catalog = createCatalog(snapshot.works)
  const indexedMs = Math.round(performance.now() - start)
  const searchStart = performance.now()
  const set = searchCatalog(catalog, 7, parseQuery({ q: 'Class 7 algebra', page: '2' }))
  const searchMs = Math.round(performance.now() - searchStart)
  assert.equal(set.total, 25_000)
  assert.equal(set.works.length, 24)
  assert.equal(set.page, 2)
  console.log(JSON.stringify({ syntheticBooks: set.total, bytes, indexedMs, searchMs }))
})
