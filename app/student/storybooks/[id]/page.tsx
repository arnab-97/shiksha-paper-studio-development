import { notFound, redirect } from 'next/navigation'
import { bookByline, uuid } from '@/lib/storybook-schema'
import { creditBalance, getActiveStoryStudent, ownBook } from '@/lib/storybook-store'
import { WritingStudio } from '../writing-studio'
import { StorybookFocus } from '../storybook-focus'

export default async function StudioPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ view?: string }> }) {
  const [student, { id }, { view }] = await Promise.all([getActiveStoryStudent(), params, searchParams])
  if (!student) redirect('/student/login')
  if (!uuid.safeParse(id).success) notFound()
  const book = await ownBook(id, student.id)
  if (!book) notFound()
  return <StorybookFocus mode="Writing Studio"><WritingStudio key={id} initial={book} initialView={view === 'pages' || book.mode === 'manual' || book.pages.length ? 'pages' : 'draft'} credits={await creditBalance(student.id).catch(() => null)} byline={bookByline(student.full_name)} /></StorybookFocus>
}
