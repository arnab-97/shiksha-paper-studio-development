import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ArrowLeft, BookOpenText } from 'lucide-react'
import { getCatalog } from '@/lib/library/catalog'
import { BOOK_ID, CATEGORY_LABELS, LEVELS, bookHref, canRead, libraryHref, parseQuery, workLevel, type SearchParams } from '@/lib/library/catalog-core'
import { getPageStudent, isBookmarked } from '@/lib/library/student'
import { StudentPortalHeader } from '../../student-portal-header'
import { BookCover } from '../book-card'
import { BookmarkButton, ReportBook } from '../book-actions'
import { BookReader } from '../book-reader'

export const metadata = { title: 'Book details | shiksha.studio', referrer: 'no-referrer', robots: { index: false, follow: false } }

export default async function BookPage({ params, searchParams }: { params: Promise<{ workId: string }>; searchParams: Promise<SearchParams> }) {
  const student = await getPageStudent()
  if (!student) redirect('/student/login')
  const [{ workId }, filters, catalog] = await Promise.all([params, searchParams, getCatalog()])
  const query = parseQuery(filters)
  const work = BOOK_ID.test(workId) ? catalog.byId.get(workId) : undefined
  const back = libraryHref(query)
  const edition = work?.editions[0]
  const copy = edition ? catalog.readers.get(edition.readerId) : undefined
  if (!work || !edition || !copy || !canRead(work, student.studentClass)) return (
    <div className="portal-page student-library"><StudentPortalHeader studentName={student.name} current="library" />
      <main id="student-main" tabIndex={-1} className="portal-container sl-main sl-details">
        <Link href={back} className="sl-back"><ArrowLeft size={17} aria-hidden="true" /> Back to library</Link>
        <section className="sl-empty"><BookOpenText size={25} aria-hidden="true" /><h1 className="font-serif">This book is unavailable</h1><p>It may have moved or may not be available to your class.</p><Link href="/student/library" className="portal-button">Browse the library</Link></section>
        <ReportBook workId={BOOK_ID.test(workId) ? workId : 'unavailable'} title="Unavailable library title" />
      </main>
    </div>
  )
  if (work.id !== workId) redirect(bookHref(work.id, query))
  const saved = await isBookmarked(student, [work.id, ...work.aliases])
  return (
    <div className="portal-page student-library"><StudentPortalHeader studentName={student.name} current="library" />
      <main id="student-main" tabIndex={-1} className="portal-container sl-main sl-details">
        <Link href={back} className="sl-back"><ArrowLeft size={17} aria-hidden="true" /> Back to {query.tab === 'shelf' ? 'My Shelf' : 'library'}</Link>
        <div className="sl-detail-layout">
          <div className="sl-detail-cover"><BookCover work={work} /></div>
          <div className="sl-detail-copy">
            <span className="sl-eyebrow">{CATEGORY_LABELS[work.category]}</span>
            <h1 className="sl-title font-serif text-balance" dir="auto">{work.title}</h1>
            <p className="sl-author">{work.author}</p>
            <p>{work.description}</p>
            <ul className="sl-detail-meta"><li>English</li><li>{work.classLevel ? `Class ${work.classLevel}` : `Class ${work.minClass}+`}</li><li>{LEVELS[workLevel(work)]}</li><li>{work.board ?? work.subject}</li>{work.historical && <li>Historical edition</li>}</ul>
            {work.historical && <p className="sl-historical-note">Read this in its historical context, not as current school guidance.</p>}
            <div className="sl-detail-actions">
              <a className="portal-button" href="#book-reading"><BookOpenText size={17} aria-hidden="true" /> Read here</a>
              {saved === null ? <p>Your shelf is temporarily unavailable.</p> : <BookmarkButton workId={work.id} initiallySaved={saved} />}
            </div>
          </div>
        </div>
        <BookReader edition={edition} copy={copy} chapterParam={filters.chapter} query={query} />
        <ReportBook workId={work.id} title={work.title} />
      </main>
    </div>
  )
}
