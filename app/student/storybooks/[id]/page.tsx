import { notFound, redirect } from 'next/navigation'
import { bookByline, uuid } from '@/lib/storybook-schema'
import { creditBalance, getActiveStoryStudent, ownBook } from '@/lib/storybook-store'
import { WritingStudio } from '../writing-studio'

export default async function StudioPage({ params }: { params: Promise<{ id: string }> }) {
  const [student, { id }] = await Promise.all([getActiveStoryStudent(), params])
  if (!student) redirect('/student/login')
  if (!uuid.safeParse(id).success) notFound()
  const book = await ownBook(id, student.id)
  if (!book) notFound()
  return <WritingStudio key={id} initial={book} credits={await creditBalance(student.id).catch(() => null)} byline={bookByline(student.full_name)} />
}
