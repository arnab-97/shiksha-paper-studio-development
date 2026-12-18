import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ArrowLeft, BookOpenText, ExternalLink } from 'lucide-react'
import { getCatalog } from '@/lib/library/catalog'
import { BOOK_ID, CATEGORY_LABELS, LEVELS, bookHref, canRead, editionMatches, languageName, libraryHref, parseQuery, workLevel, type SearchParams } from '@/lib/library/catalog-core'
import { getPageStudent, isBookmarked } from '@/lib/library/student'
import { StudentPortalHeader } from '../../student-portal-header'
import { BookCover } from '../book-card'
import { BookmarkButton, ReportBook } from '../book-actions'

export const metadata = { title: 'Book details | shiksha.studio', referrer: 'no-referrer', robots: { index: false, follow: false } }

export default async function BookPage({ params, searchParams }: { params: Promise<{ workId: string }>; searchParams: Promise<SearchParams> }) {
  const student = await getPageStudent()
  if (!student) redirect('/student/login')
  const [{ workId }, filters, catalog] = await Promise.all([params, searchParams, getCatalog()])
  const query = parseQuery(filters)
  const work = BOOK_ID.test(workId) ? catalog.byId.get(workId) : undefined
  const back = libraryHref(query)
  if (!work || !canRead(work, student.studentClass)) return (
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
  const editions = work.editions.toSorted((a, b) => Number(editionMatches(b, query)) - Number(editionMatches(a, query)))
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
            <ul className="sl-detail-meta"><li>{work.classLevel ? `Class ${work.classLevel}` : `Class ${work.minClass}+`}</li><li>{LEVELS[workLevel(work)]}</li><li>{work.board ?? (work.category === 'textbooks' ? 'Supplementary' : work.subject)}</li>{work.historical && <li>Historical edition</li>}</ul>
            {work.historical && <p className="sl-historical-note">Read this in its historical context, not as current school guidance.</p>}
            {saved === null ? <p>Your shelf is temporarily unavailable.</p> : <BookmarkButton workId={work.id} initiallySaved={saved} />}
            <section className="sl-editions" aria-labelledby="library-editions"><h2 id="library-editions" className="font-serif">Read the book</h2><p>Reading links open on the provider&apos;s website in a new tab. Your progress is not tracked here.</p>
              {editions.map(edition => <article className="sl-edition" key={`${edition.provider}:${edition.sourceId}:${edition.language}:${edition.format}:${edition.url}`}>
                <div><h3>{edition.title ?? languageName(edition.language)}</h3><p>{edition.title && `${languageName(edition.language)} · `}{edition.format}{edition.year && ` · ${edition.year}`}</p></div>
                <a className="portal-button" href={edition.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">Read free on {edition.provider} <ExternalLink size={17} aria-hidden="true" /><span className="sr-only"> (opens in a new tab)</span></a>
                <p><strong>{edition.license}</strong><br />{edition.credit}</p>
              </article>)}
            </section>
            <ReportBook workId={work.id} title={work.title} />
          </div>
        </div>
      </main>
    </div>
  )
}
