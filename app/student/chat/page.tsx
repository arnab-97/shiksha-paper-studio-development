import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { getStudentSession } from '@/lib/student-session'
import { StudentPortalHeader } from '../student-portal-header'
import { StudentChatClient } from './student-chat-client'

export const metadata = { title: 'Chat with the mystery bot | shiksha.studio', description: 'Ask questions to your secret study buddy.' }

const DAILY_MESSAGE_LIMIT = 10
const WINDOW_MS = 24 * 60 * 60 * 1000

export default async function StudentChatPage() {
  const session = await getStudentSession()
  if (!session) redirect('/student/login')
  const admin = createAdminClient()

  const since = new Date(Date.now() - WINDOW_MS).toISOString()
  const [{ data: messages }, { data: recentUserMessages }, { data: student }] = await Promise.all([
    admin.from('chatbot_messages').select('id,role,content,created_at').eq('student_id', session.studentId).order('created_at', { ascending: true }).limit(200),
    admin.from('chatbot_messages').select('created_at').eq('student_id', session.studentId).eq('role', 'user').gte('created_at', since),
    admin.from('students').select('full_name,is_active').eq('id', session.studentId).maybeSingle(),
  ])
  if (!student?.is_active) redirect('/student/login')

  const messagesUsed = (recentUserMessages ?? []).length

  return (
    <div className="portal-page">
      <StudentPortalHeader studentName={student.full_name} current="chat" />
      <main className="portal-container">
        <section className="portal-hero" aria-labelledby="chat-heading">
          <div>
            <span className="portal-eyebrow">Study buddy</span>
            <h1 id="chat-heading" className="portal-title">Mystery Chat</h1>
            <p className="portal-lede">
              Ask your secret study buddy anything — homework, concepts, or study tips. Its real name is a mystery (it never tells the same one twice!), but it will proudly say it was created by <strong>Arnab Manna</strong>.
            </p>
          </div>
        </section>
        <StudentChatClient
          initialMessages={messages ?? []}
          initialUsed={messagesUsed}
          messageLimit={DAILY_MESSAGE_LIMIT}
        />
      </main>
    </div>
  )
}
