import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ArrowLeft, Zap } from 'lucide-react'
import { getStudentSprintView } from '@/lib/daily-sprint'
import { createAdminClient } from '@/lib/supabase/admin'
import { getStudentSession } from '@/lib/student-session'
import { StudentPortalHeader } from '../student-portal-header'
import { SprintRunner } from './sprint-runner'
import { StudentRewardCelebration } from '../reward-celebration'
import type { SprintView } from './sprint-types'

export const metadata = {
  title: 'Daily Sprint | shiksha.studio',
  description: 'Answer 10 fresh MCQs every day, built from your class syllabus.',
  robots: { index: false, follow: false },
}

const dayFormat = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })

export default async function StudentSprintPage() {
  const session = await getStudentSession()
  if (!session) redirect('/student/login')
  const admin = createAdminClient()
  const { data: student } = await admin.from('students').select('id,owner_id,full_name,class_level,is_active').eq('id', session.studentId).maybeSingle()
  if (!student?.is_active) redirect('/student/login')

  let view: SprintView | null = null
  let failure = ''
  try {
    view = await getStudentSprintView(admin, { id: student.id, owner_id: student.owner_id, class_level: student.class_level }) as SprintView
  } catch {
    failure = 'Today’s Daily Sprint could not be prepared right now. Please try again in a moment.'
  }

  return <div className="portal-page field-desk font-sans">
    <StudentPortalHeader studentName={student.full_name} current="assessments" />
    <StudentRewardCelebration />
    <main id="student-main" tabIndex={-1} className="portal-container sprint-container">
      <div className="sprint-top">
        <Link className="sprint-back" href="/student/assessments"><ArrowLeft size={16} aria-hidden="true" /> Study Desk</Link>
        <p className="sprint-kicker"><Zap size={16} aria-hidden="true" /> DAILY SPRINT</p>
        <h1 className="text-balance">Today&apos;s 10-MCQ <em>Daily Sprint</em></h1>
        {view && <p className="sprint-subtitle">{view.set.subject} · {view.set.topic} · <time dateTime={view.set.date}>{dayFormat.format(new Date(`${view.set.date}T00:00:00Z`))}</time></p>}
      </div>
      {view ? <SprintRunner view={view} /> : <div className="sprint-failure">
        <p role="alert" className="form-error">{failure}</p>
        <Link className="portal-button portal-button-secondary" href="/student/sprint">Try again</Link>
      </div>}
    </main>
  </div>
}
