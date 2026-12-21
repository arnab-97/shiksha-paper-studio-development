import { redirect } from 'next/navigation'
import { Bell } from 'lucide-react'
import { communityMember } from '@/lib/community/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getStudentSession } from '@/lib/student-session'
import { StudentPortalHeader } from '../student-portal-header'
import { NotificationCenter } from './notification-center'

export const metadata = {
  title: 'Notifications | shiksha.studio',
  description: 'Read exam and result release notices and manage alerts on this device.',
  robots: { index: false, follow: false },
}

export default async function StudentNotificationsPage() {
  const session = await getStudentSession()
  if (!session) redirect('/student/login')
  const { data: student } = await createAdminClient().from('students').select('full_name').eq('id', session.studentId).eq('is_active', true).maybeSingle()
  if (!student) redirect('/student/login')
  const community = await communityMember('student', session.studentId).catch(() => null)
  return <div className="portal-page profile-page">
    <StudentPortalHeader studentName={student.full_name} current="notifications" />
    <main id="student-main" tabIndex={-1} className="portal-container profile-container">
      <header className="profile-intro">
        <p className="studio-kicker"><Bell size={16} aria-hidden="true" /> STUDY DESK</p>
        <h1 className="font-serif text-balance">My <em>notifications.</em></h1>
        <p>Find new exam and result releases in one place.</p>
      </header>
      <NotificationCenter studentId={session.studentId} hasCommunity={!!community} />
    </main>
  </div>
}
