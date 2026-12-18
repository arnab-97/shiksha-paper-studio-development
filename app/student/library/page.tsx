import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ArrowLeft, ArrowRight, BookOpen, Bookmark, LibraryBig, SearchX, X } from 'lucide-react'
import { getCatalog } from '@/lib/library/catalog'
import { BOARDS, LEVELS, TABS, libraryHref, parseQuery, searchCatalog, type SearchParams } from '@/lib/library/catalog-core'
import { getBookmarkOrder, getPageStudent } from '@/lib/library/student'
import { StudentPortalHeader } from '../student-portal-header'
import { BookCard } from './book-card'
import { FilterSidebar, LibraryFilters, type Facet } from './filters'

export const metadata = { title: 'Student Library | shiksha.studio', description: 'Browse English-language books and read them directly in your student library.', robots: { index: false, follow: false } }
const counts = new Intl.NumberFormat('en-IN')
const choices = (items: string[], label = (x: string) => x) => [...new Set(items)].sort((a, b) => label(a).localeCompare(label(b))).map(value => ({ value, label: label(value) }))

export default async function LibraryPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const student = await getPageStudent()
  if (!student) redirect('/student/login')
  const [catalog, params] = await Promise.all([getCatalog(), searchParams])
  const query = parseQuery(params)
  const bookmarks = query.tab === 'shelf' ? await getBookmarkOrder(student, catalog) : undefined
  const { works, total, page, pageCount, eligible } = searchCatalog(catalog, student.studentClass, query, bookmarks ?? undefined)
  const facets: Facet[] = [
    { name: 'grade', label: 'Class', value: query.classLevel?.toString() ?? '', choices: Array.from({ length: student.studentClass }, (_, i) => ({ value: String(i + 1), label: `Class ${i + 1}` })) },
    { name: 'board', label: 'Board', value: query.board, choices: BOARDS.map(board => ({ value: board, label: board })) },
    { name: 'subject', label: 'Subject', value: query.subject, choices: choices(eligible.map(work => work.subject)) },
    { name: 'level', label: 'Reading level', value: query.level, choices: Object.entries(LEVELS).map(([value, label]) => ({ value, label })) },
  ]
  const heading = TABS.find(tab => tab.id === query.tab)?.label ?? 'All books'
  const active = facets.filter(facet => facet.value)
  const emptyShelf = query.tab === 'shelf' && !bookmarks?.size && !query.q && !active.length
  const facetKeys = { grade: 'classLevel', board: 'board', subject: 'subject', level: 'level' } as const
  const textbookBrowse = query.tab === 'textbooks' || Boolean(query.board)
  const noTextbooks = textbookBrowse && !eligible.some(work => work.category === 'textbooks' && (!query.board || work.board === query.board))

  return (
    <div className="portal-page student-library">
      <StudentPortalHeader studentName={student.name} current="library" />
      <main id="student-main" tabIndex={-1} className="portal-container sl-main">
        <section className="sl-hero" aria-labelledby="library-title">
          <div className="sl-hero-copy">
            <span className="sl-eyebrow"><LibraryBig size={16} aria-hidden="true" /> Student workspace</span>
            <h1 id="library-title" className="sl-title font-serif text-balance">Student Library</h1>
            <p>Read English-language books right here, for free. The textbook shelf is reserved for NCERT and CBSE.</p>
          </div>
          <div className="sl-class-note"><span>YOUR READING ACCESS</span><strong>Class {student.studentClass}</strong><span>{counts.format(eligible.length)} {eligible.length === 1 ? 'book' : 'books'} available to you</span></div>
        </section>
        <LibraryFilters key={libraryHref(query)} facets={facets} query={query} />
        <nav aria-label="Library shelves" className="sl-tabs">
          {TABS.map(tab => <Link key={tab.id} prefetch={false} href={libraryHref({ ...query, tab: tab.id, classLevel: tab.id === 'class' || tab.id === 'shelf' ? null : query.classLevel, board: tab.id === 'all' || tab.id === 'textbooks' ? query.board : '', page: 1 })} aria-current={query.tab === tab.id ? 'page' : undefined}>{tab.id === 'shelf' && <Bookmark size={16} aria-hidden="true" />}{tab.label}</Link>)}
        </nav>
        <div className="sl-layout">
          <FilterSidebar key={libraryHref(query)} facets={facets} query={query} />
          <section className="sl-results" aria-labelledby="library-results">
            <div className="sl-results-heading">
              <div><h2 id="library-results" className="font-serif text-balance">{heading}</h2><p>{bookmarks === null ? 'Saved books are temporarily unavailable.' : `${counts.format(total)} ${total === 1 ? 'result' : 'results'}${query.q ? ` for “${query.q}”` : ''}`}</p></div>
              {query.tab === 'all' && <span className="sl-result-label">Free to read</span>}
            </div>
            {active.length > 0 && <ul className="sl-active" aria-label="Active filters">{active.map(facet => <li key={facet.name}><Link href={libraryHref({ ...query, [facetKeys[facet.name]]: undefined, page: 1 })} aria-label={`Clear ${facet.label.toLowerCase()} filter`}>{facet.choices.find(item => item.value === facet.value)?.label ?? facet.value}<X size={14} aria-hidden="true" /></Link></li>)}</ul>}
            {works.length > 0 ? <div className="sl-book-grid">{works.map(work => <BookCard key={work.id} work={work} query={{ ...query, page }} saved={bookmarks?.has(work.id)} />)}</div> : (
              <div className="sl-empty">
                {emptyShelf ? <Bookmark size={24} aria-hidden="true" /> : noTextbooks ? <BookOpen size={24} aria-hidden="true" /> : <SearchX size={24} aria-hidden="true" />}
                <h3>{bookmarks === null ? 'Could not load My Shelf' : emptyShelf ? 'Your shelf is empty' : noTextbooks ? `No ${query.board || 'NCERT or CBSE'} textbooks available yet` : 'No books match'}</h3>
                <p>{bookmarks === null ? 'Try opening your shelf again.' : emptyShelf ? 'Open any book and save it here to find it again later.' : noTextbooks ? 'We only list textbook editions that we have permission to share in the library. You can still read the English titles on the other shelves.' : 'Try a different search or clear filters to see more books.'}</p>
                <Link className="portal-button portal-button-secondary" href={bookmarks === null ? libraryHref({ tab: 'shelf' }) : noTextbooks || emptyShelf ? libraryHref() : libraryHref({ tab: query.tab, board: query.board })}>{bookmarks === null ? 'Try again' : noTextbooks || emptyShelf ? 'Browse English books' : 'Clear search and filters'}</Link>
              </div>
            )}
            {pageCount > 1 && <nav aria-label="Book result pages" className="sl-pagination">
              {page > 1 ? <Link prefetch={false} href={libraryHref({ ...query, page: page - 1 })}><ArrowLeft size={16} aria-hidden="true" /> Previous</Link> : <span />}
              <span>Page {page} of {pageCount}</span>
              {page < pageCount ? <Link prefetch={false} href={libraryHref({ ...query, page: page + 1 })}>Next <ArrowRight size={16} aria-hidden="true" /></Link> : <span />}
            </nav>}
          </section>
        </div>
        <footer className="sl-footer"><BookOpen size={17} aria-hidden="true" /><p><strong>{counts.format(catalog.works.length)} books library-wide.</strong> The collection grows as more titles are reviewed.</p></footer>
      </main>
    </div>
  )
}
