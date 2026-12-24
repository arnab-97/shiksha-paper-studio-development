import { notFound, redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { getStudentSession } from '@/lib/student-session'
import { StudentQuiz, StudentQuizEnded } from './quiz'
import { ExamBuddy } from '../../pip-exam-buddy'
import { isBuddyId } from '../../pip-buddies'
import { isChristmasSeason } from '../../christmas-season'
import { answerSheetPrefix, isStoredAnswerSheet } from '@/lib/answer-sheet'

type Props = { params: Promise<{ id: string }> }

export default async function StudentQuizPage({ params }: Props) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const session = await getStudentSession()
  if (!session) redirect('/student/login')
  const admin = createAdminClient()
  const [{ data: student }, { data: assignment }, { data: assessment }, { data: attempt }] = await Promise.all([
    admin.from('students').select('id,owner_id,is_active').eq('id', session.studentId).maybeSingle(), 
    admin.from('assessment_assignments').select('id').eq('assessment_id', id).eq('student_id', session.studentId).maybeSingle(),
    admin.from('assessments').select('id,owner_id,title,paper_id,status,starts_at,ends_at,question_pdf_path').eq('id', id).maybeSingle(),
    admin.from('student_attempts').select('id,status,started_at,paused_seconds,answer_sheet_files,focus_events').eq('assessment_id', id).eq('student_id', session.studentId).maybeSingle(),
  ])
  if (!student?.is_active) redirect('/student/login')
  if (!assignment || !assessment || !attempt || assessment.owner_id !== student.owner_id) notFound()
  if (attempt.status !== 'in_progress') redirect('/student/assessments')
  const { data: paper } = await admin.from('question_papers').select('duration_minutes').eq('id', assessment.paper_id).eq('owner_id', assessment.owner_id).maybeSingle()
  if (!paper) notFound()
  const now = Date.now()
  if (assessment.status === 'draft' || (assessment.starts_at && Date.parse(assessment.starts_at) > now)) redirect('/student/assessments')
  const deadline = Date.parse(attempt.started_at) + (paper.duration_minutes * 60 + (attempt.paused_seconds ?? 0)) * 1000
  if (!['live', 'scheduled'].includes(assessment.status) || (assessment.ends_at && Date.parse(assessment.ends_at) <= now) || deadline <= now) {
    return <StudentQuizEnded assessmentId={id} />
  }
  const [{ data: questions }, { data: responses }, { data: messages }, { data: buddySettings }] = await Promise.all([
    admin.from('questions').select('id,question_text,question_type,options,marks,section_heading').eq('owner_id', assessment.owner_id).eq('paper_id', assessment.paper_id).eq('approval_status', 'approved').order('source_position', { ascending: true, nullsFirst: false }).order('created_at').order('id'),
    admin.from('student_responses').select('question_id,response').eq('attempt_id', attempt.id),
    admin.from('assessment_messages').select('id,sender_role,body,created_at').eq('assessment_id', id).eq('student_id', session.studentId).eq('owner_id', student.owner_id).order('created_at', { ascending: true }).limit(100),
    admin.rpc('student_buddy_preferences_for_session', { p_student: session.studentId, p_buddy: null, p_nickname: null }),
  ])
  if (!questions?.length) notFound()
  const prefix = answerSheetPrefix(assessment.owner_id, id, session.studentId, attempt.id)
  const initialSheets = (Array.isArray(attempt.answer_sheet_files) ? attempt.answer_sheet_files as unknown[] : []).filter(file => isStoredAnswerSheet(file, prefix)).map(file => ({ id: file.path.slice(prefix.length), fileName: file.fileName, size: file.size }))
  const hasPdf = Boolean(assessment.question_pdf_path?.startsWith(`${assessment.owner_id}/assessment-question-papers/${id}/`))
  const selectedBuddy = buddySettings?.preferences?.buddy
  const focusBuddy = buddySettings?.active === true ? <ExamBuddy id={isBuddyId(selectedBuddy) ? selectedBuddy : 'fox'} studentId={session.studentId} christmas={isChristmasSeason(new Date(now))} /> : null
  return <StudentQuiz assessmentId={id} title={assessment.title} durationMinutes={paper.duration_minutes} startedAt={attempt.started_at} pausedSeconds={attempt.paused_seconds ?? 0} initialFocusEvents={attempt.focus_events ?? 0} questions={questions} initialResponses={responses ?? []} initialMessages={messages ?? []} hasPdf={hasPdf} initialSheets={initialSheets} focusBuddy={focusBuddy} />
}
