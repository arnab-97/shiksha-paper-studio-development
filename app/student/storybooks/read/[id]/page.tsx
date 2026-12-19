import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { uuid } from '@/lib/storybook-schema'
import { bookDb, getActiveStoryStudent, libraryBook } from '@/lib/storybook-store'
import { LibraryReactions, StoryReader } from '../../story-reader'
import { StorybookFocus } from '../../storybook-focus'

export default async function ReadStory({ params }: { params: Promise<{ id: string }> }) {
  const [student, { id }] = await Promise.all([getActiveStoryStudent(), params])
  if (!student) redirect('/student/login')
  if (!uuid.safeParse(id).success) notFound()
  const book = await libraryBook(id, student.owner_id)
  if (!book?.published_id) notFound()
  const db = bookDb()
  const [likes, mine] = await Promise.all([
    db.from('storybook_likes').select('book_id', { count: 'exact', head: true }).eq('book_id', id),
    db.from('storybook_likes').select('book_id').eq('book_id', id).eq('student_id', student.id).maybeSingle(),
  ])
  return <StorybookFocus mode="Reading room"><div className="story-reading-shell"><Link className="story-back" href="/student/storybooks?tab=library#story-shelf"><ArrowLeft size={17} aria-hidden="true" /> School Library</Link>
    <h1 className="sr-only">Read {book.published.title}</h1>
    <StoryReader bookId={id} snapshot={book.published} publication={book.published_id} />
    <LibraryReactions bookId={id} publication={book.published_id} initiallyLiked={!!mine.data} initialCount={likes.count ?? 0} />
  </div></StorybookFocus>
}
