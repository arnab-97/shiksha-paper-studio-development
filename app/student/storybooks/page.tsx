import Link from 'next/link'
import Image from 'next/image'
import { redirect } from 'next/navigation'
import { ArrowRight, BookOpen, Feather, LibraryBig, LockKeyhole } from 'lucide-react'
import { bookDb, creditBalance, getActiveStoryStudent } from '@/lib/storybook-store'
import type { Art } from '@/lib/storybook-schema'
import { BookStarter } from './prose-draft'
import { DeleteBookButton } from './delete-book'
import { Cover } from './story-reader'
import { StudentPortalHeader } from '../student-portal-header'

const size = 12
export default async function StorybookShelf({ searchParams }: { searchParams: Promise<{ tab?: string; page?: string }> }) {
  const student = await getActiveStoryStudent()
  if (!student) redirect('/student/login')
  const search = await searchParams
  const library = search.tab === 'library'
  const page = /^\d{1,3}$/.test(search.page ?? '') ? Math.max(1, Number(search.page)) : 1
  const first = (page - 1) * size
  const db = bookDb()
  const credits = !library ? creditBalance(student.id).catch(() => null) : null
  const books = library
    ? await db.from('storybook_books').select('id,published_id,title:published->>title,byline:published->>byline,cover:published->cover,pages:published->pages,author:students!storybook_books_student_id_fkey!inner(id),storybook_likes!storybook_likes_book_id_fkey(count)').eq('published_roster', student.owner_id).eq('author.owner_id', student.owner_id).eq('author.is_active', true).eq('hidden', false).not('published_id', 'is', null).order('published_at', { ascending: false }).order('id').range(first, first + size)
    : await db.from('storybook_books').select('id,title,cover,pages,published_id,hidden,mode').eq('student_id', student.id).order('updated_at', { ascending: false }).order('id').range(first, first + size)
  const shelfLink = (number: number) => `/student/storybooks?${library ? 'tab=library&' : ''}page=${number}#story-shelf`
  return <>
    <StudentPortalHeader studentName={student.full_name} current="storybooks" />
    <main id="student-main" tabIndex={-1} className="portal-container story-container">
    {!library && <section className="story-hero" aria-labelledby="story-title">
      <div className="story-hero-copy">
        <p className="story-kicker"><Feather aria-hidden="true" size={16} /> THE CREATIVE DESK</p>
        <h1 id="story-title" className="font-serif text-balance">Storybook <em>Studio.</em></h1>
        <BookStarter credits={(await credits)?.text ?? null} />
      </div>
      <div className="story-hero-art"><Image alt="" src="/storybook-studio-cover.png" fill priority sizes="(max-width: 720px) 100vw, 38vw" /></div>
    </section>}
    <section id="story-shelf" className="story-shelf" aria-labelledby="shelf-heading">
      <nav aria-label="Storybook shelves" className="story-tabs"><Link aria-current={!library ? 'page' : undefined} href="/student/storybooks#story-shelf"><BookOpen size={17} aria-hidden="true" /> My Books</Link><Link aria-current={library ? 'page' : undefined} href="/student/storybooks?tab=library#story-shelf"><LibraryBig size={17} aria-hidden="true" /> School Library</Link></nav>
      <header className="story-shelf-heading"><div>{library ? <h1 id="shelf-heading" className="font-serif">School <em>Library.</em></h1> : <h2 id="shelf-heading" className="font-serif">My Books</h2>}<p>{library ? 'Read stories shared by students on your educator’s roster.' : 'Pick up where you left off or start a new story.'}</p></div>{!library && <span className="story-privacy"><LockKeyhole size={15} aria-hidden="true" /> Private until published</span>}</header>
      {books.error ? <p role="alert">The shelf could not be loaded. Refresh to try again.</p> : books.data.length ? <div className="story-shelf-grid">{books.data.slice(0, size).map((book, index) => {
        const details = book as typeof book & { byline?: string; storybook_likes?: { count: number }[]; hidden?: boolean; mode?: string }
        const publication = library ? book.published_id : undefined
        const pages = Array.isArray(book.pages) ? book.pages.length : 0
        return <div key={book.id} className="story-shelf-item">
          <Link className="story-shelf-book" href={library ? `/student/storybooks/read/${book.id}` : `/student/storybooks/${book.id}`}>
            <Cover bookId={book.id} title={book.title} cover={book.cover as Art | null} publication={publication} variant={index % 3} thumbnail />
            <span className="story-book-meta"><strong>{book.title}</strong><span className="studio-book-details">{library ? <span>{details.byline ?? 'Student author'} · {details.storybook_likes?.[0]?.count ?? 0} likes</span> : <span className="studio-book-state" data-published={Boolean(book.published_id && !details.hidden)}>{details.hidden ? 'Hidden by an educator' : book.published_id ? 'Published' : 'Draft'}</span>}<span>{pages} {pages === 1 ? 'page' : 'pages'}</span></span><span className="story-shelf-action">{!library && details.mode === 'guided' && !pages ? 'Continue draft' : 'Open book'}</span><ArrowRight size={17} aria-hidden="true" /></span>
          </Link>
          {!library && <DeleteBookButton id={book.id} title={book.title ?? ''} />}
        </div>
      })}</div> : <div className="story-empty"><span><BookOpen size={24} aria-hidden="true" /></span><h3 className="font-serif">{library ? 'No shared stories yet' : 'Your shelf is waiting'}</h3><p>{library ? 'Stories will appear here when students publish them.' : 'Start a book and it will appear here, even before you finish it.'}</p></div>}
      {!books.error && (page > 1 || books.data.length > size) && <nav className="story-actions" aria-label="Shelf pages">{page > 1 && <Link className="portal-button portal-button-secondary" href={shelfLink(page - 1)}>Previous</Link>}{books.data.length > size && <Link className="portal-button portal-button-secondary" href={shelfLink(page + 1)}>More books</Link>}</nav>}
    </section>
    </main>
  </>
}
