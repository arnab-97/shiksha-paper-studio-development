import 'server-only'

import { createCms } from 'v0-cms'
import config, { librarySnapshot } from '@/v0-cms.config'
import snapshot from './published.json'
import { createCatalog } from './catalog-core'
import { indexReaders } from './reader'

const cms = createCms({ config })
let cachedCatalog: ReturnType<typeof loadCatalog> | undefined

async function loadCatalog() {
  const [curated, overrides, readingCopies] = await Promise.all([
    cms.getEntries('library-books'), cms.getEntries('library-overrides'), cms.getEntries('library-readers'),
  ])
  const activeOverrides = overrides.filter(entry => entry.data.status === 'published')
  const suppressed = new Set(activeOverrides.filter(entry => entry.data.suppress).map(entry => entry.data.workId))
  const featured = new Set(activeOverrides.filter(entry => entry.data.featured).map(entry => entry.data.workId))
  const imported = librarySnapshot.parse(snapshot).works
  const all = [...curated.map(entry => ({ ...entry.data, id: entry.slug })), ...imported]
  const readers = indexReaders(readingCopies)
  return { ...createCatalog(all.map(work => featured.has(work.id) ? { ...work, featured: true } : work), readers, suppressed), readers }
}

export function getCatalog() {
  if (process.env.NODE_ENV !== 'production') return loadCatalog()
  cachedCatalog ??= loadCatalog().catch(error => {
    cachedCatalog = undefined
    throw error
  })
  return cachedCatalog
}
