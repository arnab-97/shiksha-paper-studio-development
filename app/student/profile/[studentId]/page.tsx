import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { getActiveStoryStudent } from '@/lib/storybook-store'
import { getStudentSession } from '@/lib/student-session'
import { getProfileBooks, getRosterProfile } from '@/lib/student-roster-profile'
import { profileLoginDestination, studentBadgeId, studentProfilePath } from '@/lib/student-profile-links'
import { ProfileBookshelf, RosterBadgeShowcase, RosterProfileHero } from '../profile-showcase'
import { StudentPortalHeader } from '../../student-portal-header'

export const metadata = { title: 'Student showcase | shiksha.studio', description: 'Profile, badges and published books, shared with your school roster.', robots: { index: false, follow: false } }

type Props = { params: Promise<{ studentId: string }>; searchParams: Promise<{ badge?: string; books?: string }> }

export default async function SharedStudentProfilePage({ params, searchParams }: Props) {
  const [{ studentId }, search] = await Promise.all([params, searchParams])
  const badge = typeof search.badge === 'string' && studentBadgeId.test(search.badge) ? search.badge : undefined
  const destination = profileLoginDestination(`/student/profile/${studentId}${badge ? `?badge=${badge}` : ''}`)
  if (!destination) notFound()
  if (!await getStudentSession()) redirect(`/student/login?next=${encodeURIComponent(destination)}`)
  const viewer = await getActiveStoryStudent()
  if (!viewer) notFound()
  const student = await getRosterProfile(viewer.id, studentId)
  if (!student) notFound()
  const page = typeof search.books === 'string' && /^\d{1,3}$/.test(search.books) ? Math.max(1, Number(search.books)) : 1
  const shelf = await getProfileBooks(student.id, viewer, page)
  return <div className="portal-page profile-page">
    <StudentPortalHeader studentName={viewer.full_name} current={viewer.id === student.id ? 'profile' : 'classmates'} />
    <main id="student-main" tabIndex={-1} className="portal-container profile-container classmate-page">
      <div className="roster-profile-page student-space-theme" data-theme={student.theme}>
        <nav className="profile-back roster-profile-nav" aria-label="Profile navigation">
          <Link href={viewer.id === student.id ? '/student/profile' : '/student/community'}><ArrowLeft size={16} aria-hidden="true" />{viewer.id === student.id ? 'Back to My profile' : 'Study Circle'}</Link>
          {viewer.id !== student.id && <Link href="/student/classmates">Classmates</Link>}
        </nav>
        <RosterProfileHero student={student} />
        {badge && <RosterBadgeShowcase student={student} featured={badge} />}
        <ProfileBookshelf shelf={shelf} page={page} path={studentProfilePath(student.id, student.username)} />
        {!badge && <RosterBadgeShowcase student={student} />}
      </div>
    </main>
  </div>
}
