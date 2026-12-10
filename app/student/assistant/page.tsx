import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { getStudentSession } from '@/lib/student-session'
import { StudentPortalHeader } from '../student-portal-header'
import { StudentAssistantChat } from './student-assistant-chat'

export default async function StudentAssistantPage() {
  const session = await getStudentSession()
  if (!session) redirect('/student/login')

  const { data: student } = await createAdminClient()
    .from('students')
    .select('full_name, is_active')
    .eq('id', session.studentId)
    .maybeSingle()
  if (!student?.is_active) redirect('/student/login')

  return (
    <div className="portal-page">
      <StudentPortalHeader studentName={student.full_name} current="assistant" />
      <main className="portal-container">
        <section className="portal-hero" aria-labelledby="assistant-heading">
          <div>
            <span className="portal-eyebrow">Study help</span>
            <h1 id="assistant-heading" className="portal-title">Study assistant</h1>
            <p className="portal-lede">
              Ask about concepts, practice questions, or revision. Your name stays private, and you can send up to 10 messages every 24 hours.
            </p>
          </div>
        </section>
        <StudentAssistantChat />
      </main>
    </div>
  )
}
