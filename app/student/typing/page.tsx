import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { getStudentSession } from '@/lib/student-session'
import { StudentPortalHeader } from '../student-portal-header'
import { TypingGame } from '../typing-game'

export const metadata = {
  title: 'Typing practice | shiksha.studio',
  description: 'Build typing accuracy and speed with short, encouraging practice rounds.',
  robots: { index: false, follow: false },
}

export default async function StudentTypingPage() {
  const session = await getStudentSession()
  if (!session) redirect('/student/login')

  const { data: student } = await createAdminClient()
    .from('students')
    .select('full_name,is_active')
    .eq('id', session.studentId)
    .maybeSingle()

  if (!student?.is_active) redirect('/student/login')

  return (
    <div className="portal-page typing-page">
      <StudentPortalHeader studentName={student.full_name} current="typing" />
      <main id="student-main" tabIndex={-1} className="portal-container typing-container">
        <header className="typing-hero">
          <div>
            <p className="typing-kicker">STUDENT WORKSPACE</p>
            <h1 className="font-serif text-balance">Typing <em>practice.</em></h1>
            <p>Build a steady rhythm, one careful word at a time. Your results stay on this page and are not saved.</p>
          </div>
          <div className="typing-hero-note"><span>Accuracy first</span><strong>Speed comes with practice.</strong></div>
        </header>
        <TypingGame />
      </main>
    </div>
  )
}
