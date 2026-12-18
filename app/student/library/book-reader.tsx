import Link from 'next/link'
import { ArrowLeft, ArrowRight, BookOpenText } from 'lucide-react'
import { bookHref, type Edition, type Query } from '@/lib/library/catalog-core'
import { selectChapter, type ReadingCopy } from '@/lib/library/reader'

const sectionId = 'book-reading'

export function BookReader({ edition, copy, chapterParam, query }: { edition: Edition; copy: ReadingCopy; chapterParam: string | string[] | undefined; query: Query }) {
  const { chapters, workId } = copy
  const number = selectChapter(chapterParam, chapters.length)
  const chapter = chapters[number - 1]
  const base = bookHref(workId, query)
  const chapterLink = (number: number) => `${base}${base.includes('?') ? '&' : '?'}chapter=${number}#${sectionId}`

  return (
    <section id={sectionId} className="sl-reader" aria-labelledby="book-chapter" tabIndex={-1} lang="en">
      <header className="sl-reader-header">
        <p className="sl-eyebrow"><BookOpenText size={16} aria-hidden="true" /> In-site reader · English</p>
        {chapters.length > 1 && <details key={number} className="sl-reader-contents">
          <summary>Contents</summary>
          <ol>{chapters.map((item, index) => (
            <li key={index}><Link prefetch={false} href={chapterLink(index + 1)} aria-current={index + 1 === number ? 'page' : undefined}>{item.title}</Link></li>
          ))}</ol>
        </details>}
      </header>
      <article className="sl-reader-text">
        <h2 id="book-chapter" className="font-serif text-balance">{chapter.title}</h2>
        {chapter.paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>)}
      </article>
      {chapters.length > 1 && <nav aria-label="Reading sections" className="sl-reader-navigation">
        {number > 1 && <Link prefetch={false} className="portal-button portal-button-secondary" href={chapterLink(number - 1)}><ArrowLeft size={16} aria-hidden="true" /> Previous</Link>}
        <span>Section {number} of {chapters.length}</span>
        {number < chapters.length && <Link prefetch={false} className="portal-button portal-button-secondary" href={chapterLink(number + 1)}>Next <ArrowRight size={16} aria-hidden="true" /></Link>}
      </nav>}
      <footer className="sl-reader-credit"><strong>{edition.license}</strong><p>{edition.credit}</p></footer>
    </section>
  )
}
