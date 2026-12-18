import Link from 'next/link'
import { ArrowUpRight, Bookmark, BookOpenText, Compass, Feather, GraduationCap } from 'lucide-react'
import { bookHref, CATEGORY_LABELS, editionMatches, languageName, type Query, type Work } from '@/lib/library/catalog-core'

const coverIcons = { textbooks: GraduationCap, stories: Feather, reference: Compass, classics: BookOpenText }

export function BookCover({ work }: { work: Work }) {
  const Icon = coverIcons[work.category]
  return (
    <div className="sl-cover" data-category={work.category} aria-hidden="true">
      <div className="sl-cover-frame">
        <span className="sl-cover-label">{CATEGORY_LABELS[work.category]}</span>
        <Icon size={25} strokeWidth={1.35} />
        <span className="sl-cover-title font-serif" dir="auto">{work.title}</span>
      </div>
    </div>
  )
}

export function BookCard({ work, query, saved }: { work: Work; query: Query; saved?: boolean }) {
  const editions = work.editions.filter(edition => editionMatches(edition, query))
  const languages = [...new Set(editions.map(edition => edition.language))]
  const format = editions[0].format
  return (
    <article className="sl-book-card">
      <Link href={bookHref(work.id, query)} className="sl-card-link" prefetch={false}>
        <BookCover work={work} />
        <div className="sl-card-info">
          <h3 dir="auto">{work.title}</h3>
          <p>{work.author}</p>
          <div className="sl-card-meta"><span>{work.classLevel ? `Class ${work.classLevel}` : `Class ${work.minClass}+`}</span><span>{languageName(languages[0])}{languages.length > 1 ? ` +${languages.length - 1}` : ''}</span><span>{format}</span></div>
          <div className="sl-card-bottom"><span>{work.historical ? 'Historical edition' : work.board ?? work.subject}</span>{saved ? <Bookmark size={16} fill="currentColor" aria-label="Saved to My Shelf" /> : <ArrowUpRight size={16} aria-hidden="true" />}</div>
        </div>
      </Link>
    </article>
  )
}
