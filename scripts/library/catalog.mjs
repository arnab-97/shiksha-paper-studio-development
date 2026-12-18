import { randomUUID } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { once } from 'node:events'
import { finished } from 'node:stream/promises'
import { tmpdir } from 'node:os'
import { isAbsolute, join, resolve, sep } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { createGunzip } from 'node:zlib'
import { createCms } from 'v0-cms'
import { z } from 'zod'
import config, { libraryId, librarySnapshot, libraryWork } from '../../v0-cms.config.ts'
import { createCatalog, onsiteEditions, workTerms } from '../../lib/library/catalog-core.ts'
import { indexReaders } from '../../lib/library/reader.ts'

const root = fileURLToPath(new URL('../../', import.meta.url))
const published = join(root, 'lib/library/published.json')
const stage = join(root, '.library-staging')
const maxSnapshotBytes = 30_000_000
const evidence = z.object({ complete: z.literal(true), noAccountOrPayment: z.literal(true), accessInIndia: z.string().min(16), rightsInIndia: z.string().min(16), ageReview: z.string().min(16), reviewer: z.string().min(3) })
const review = z.discriminatedUnion('decision', [
  z.object({ decision: z.literal('approved'), work: libraryWork.extend({ id: libraryId }), evidence }),
  z.object({ decision: z.literal('rejected'), id: libraryId, reason: z.string().min(8) }),
  z.object({ decision: z.literal('withdrawn'), id: libraryId, reason: z.string().min(8) }),
])

function sourceStream(path) {
  const stream = createReadStream(path)
  if (!path.endsWith('.gz')) return stream.setEncoding('utf8')
  const gunzip = createGunzip().setEncoding('utf8')
  stream.on('error', error => gunzip.destroy(error))
  return stream.pipe(gunzip)
}

async function* csvRows(stream) {
  let row = [], cell = '', quoted = false, quoteSeen = false
  for await (const chunk of stream) {
    for (const char of chunk) {
      if (quoted) {
        if (!quoteSeen) {
          if (char === '"') quoteSeen = true
          else cell += char
          continue
        }
        if (char === '"') { cell += '"'; quoteSeen = false; continue }
        quoted = false
        quoteSeen = false
        if (char !== ',' && char !== '\r' && char !== '\n') throw new Error('Invalid character after CSV quote')
      } else if (char === '"' && !cell) { quoted = true; continue }
      if (char === ',' || char === '\n') {
        row.push(cell)
        cell = ''
        if (char === '\n') { yield row; row = [] }
      } else if (char !== '\r') cell += char
      if (cell.length > 100_000 || row.length > 100) throw new Error('Oversized CSV row')
    }
  }
  if (quoted && !quoteSeen) throw new Error('Incomplete CSV export')
  if (cell || row.length) yield [...row, cell]
}

async function stageGutenberg(input, output) {
  const target = resolve(output)
  if (!target.startsWith(`${stage}${sep}`) && !target.startsWith(`${tmpdir()}${sep}`)) throw new Error('Keep candidate output under .library-staging/ or the system temporary directory')
  const temp = `${target}.${randomUUID()}.tmp`
  const writer = createWriteStream(temp, { flags: 'wx' })
  const done = finished(writer)
  done.catch(() => {})
  let header, raw = 0, pending = 0
  try {
    for await (const row of csvRows(sourceStream(input))) {
      if (!header) {
        header = row.map(cell => cell.replace(/^\uFEFF/, ''))
        if (!['Text#', 'Type', 'Title', 'Authors', 'Language'].every(name => header.includes(name))) throw new Error('Expected the official Project Gutenberg CSV header')
        continue
      }
      if (row.every(cell => !cell)) continue
      if (row.length !== header.length) throw new Error('Malformed source row; batch not imported')
      raw++
      const entry = Object.fromEntries(header.map((name, i) => [name, row[i]]))
      if (!/^\d+$/.test(entry['Text#']) || entry.Type !== 'Text' || !entry.Title.trim() || !entry.Authors.trim()) continue
      const id = entry['Text#']
      const candidate = { decision: 'pending', provider: 'Project Gutenberg', sourceId: id, url: `https://www.gutenberg.org/ebooks/${id}`, title: entry.Title, authors: entry.Authors, languages: entry.Language, subjects: entry.Subjects, source: 'Official Gutenberg CSV; metadata only, not proof of India rights or full access' }
      if (!writer.write(`${JSON.stringify(candidate)}\n`)) await Promise.race([once(writer, 'drain'), done])
      pending++
    }
    if (!raw) throw new Error('Empty source export')
    writer.end()
    await done
    await rename(temp, target)
    console.log(JSON.stringify({ provider: 'Project Gutenberg', raw, pending, excluded: raw - pending }))
  } finally {
    writer.destroy()
    await unlink(temp).catch(() => {})
  }
}

async function publish(input, apply) {
  const cms = createCms({ config })
  const [curated, overrides, previous, readingCopies] = await Promise.all([
    cms.getEntries('library-books'), cms.getEntries('library-overrides'),
    readFile(published, 'utf8').then(input => librarySnapshot.parse(JSON.parse(input))), cms.getEntries('library-readers'),
  ])
  const readers = indexReaders(readingCopies)
  const removals = new Set(overrides.filter(entry => entry.data.status === 'published' && entry.data.suppress).map(entry => entry.data.workId))
  const approved = [], decisions = new Set(), rejected = [], withdrawals = []
  let line = 0
  for await (const raw of createInterface({ input: sourceStream(input), crlfDelay: Infinity })) {
    line++
    if (!raw.trim()) continue
    if (raw.length > 100_000) throw new Error(`Oversized review record at line ${line}`)
    let record
    try { record = review.parse(JSON.parse(raw)) } catch { throw new Error(`Invalid or unreviewed record at line ${line}; keeping the previous snapshot`) }
    const id = record.decision === 'approved' ? record.work.id : record.id
    if (decisions.has(id)) throw new Error(`Repeated review ID at line ${line}`)
    decisions.add(id)
    if (record.decision === 'withdrawn') {
      const curatedBook = curated.find(book => book.slug === id || book.data.aliases.includes(id))
      if (curatedBook?.data.status === 'published' && ![curatedBook.slug, ...curatedBook.data.aliases].some(key => removals.has(key))) {
        throw new Error(`Withdraw curated book ${id} in the CMS first`)
      }
      removals.add(id)
      withdrawals.push({ id, reason: record.reason })
      continue
    }
    if (record.decision === 'rejected') { rejected.push({ id, reason: record.reason }); continue }
    const editions = onsiteEditions(record.work, readers)
    if (record.work.status !== 'published' || !editions.length) throw new Error(`Work ${id} has no eligible English in-site edition; keeping the previous snapshot`)
    const work = { ...record.work, editions }
    approved.push({ ...work, terms: workTerms(work) })
    if (approved.length > 25_000) throw new Error('Review batch exceeds 25,000 books')
  }
  if (!decisions.size) throw new Error('Empty review ledger; keeping the previous snapshot')
  const curatedWorks = curated.map(entry => ({ ...entry.data, id: entry.slug }))
  const combined = createCatalog([...curatedWorks, ...approved], readers, removals)
  const accepted = new Set(combined.works.map(work => work.id))
  const retained = approved.filter(work => accepted.has(work.id) && !curatedWorks.some(curated => curated.id === work.id))
  for (const old of previous.works) {
    const replacement = combined.byId.get(old.id)
    if (removals.has(old.id) || removals.has(replacement?.id)) continue
    if (!replacement || old.aliases.some(alias => !removals.has(alias) && combined.byId.get(alias)?.id !== replacement.id)) {
      throw new Error(`Prior book ${old.id} would disappear without a withdrawal or canonical alias; keeping the previous snapshot`)
    }
  }
  if (!retained.length && !previous.works.length && !withdrawals.length) throw new Error('No newly publishable works; keeping the previous snapshot')
  const snapshot = JSON.stringify(librarySnapshot.parse({ version: 1, works: retained })) + '\n'
  const bytes = Buffer.byteLength(snapshot)
  if (bytes > maxSnapshotBytes) throw new Error('Published metadata budget exceeds 30 MB; keeping the previous snapshot')
  const totals = { categories: {}, languages: {}, providers: {} }
  for (const book of combined.works) {
    totals.categories[book.category] = (totals.categories[book.category] ?? 0) + 1
    for (const lang of new Set(book.editions.map(edition => edition.language))) totals.languages[lang] = (totals.languages[lang] ?? 0) + 1
    for (const provider of new Set(book.editions.map(edition => edition.provider))) totals.providers[provider] = (totals.providers[provider] ?? 0) + 1
  }
  if (apply) {
    const temp = `${published}.${randomUUID()}.tmp`
    try { await writeFile(temp, snapshot, { flag: 'wx' }); await rename(temp, published) } finally { await unlink(temp).catch(() => {}) }
  }
  const priorIds = new Set(previous.works.map(work => work.id))
  console.log(JSON.stringify({ applied: apply, bytes, libraryTotal: combined.works.length, imported: retained.length, netImported: retained.length - previous.works.length, additions: retained.filter(work => !priorIds.has(work.id)).map(work => ({ id: work.id, provider: work.editions[0].provider })), held: approved.filter(work => !retained.includes(work)).map(work => work.id), rejected, withdrawals, ...totals }, null, 2))
}

const [command, file, option, ...extra] = process.argv.slice(2)
try {
  if (!file || extra.length) throw new Error('Usage: catalog.mjs stage-gutenberg INPUT.csv[.gz] .library-staging/candidates.ndjson | publish REVIEWED.ndjson [--apply]')
  if (command === 'stage-gutenberg' && option) await stageGutenberg(isAbsolute(file) ? file : resolve(file), option)
  else if (command === 'publish' && (!option || option === '--apply')) await publish(file, option === '--apply')
  else throw new Error('Use stage-gutenberg or publish; publish defaults to dry run')
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
