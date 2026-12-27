import { createAdminClient } from '@/lib/supabase/admin'
import { getStudentSession } from '@/lib/student-session'

export async function getActiveStudentAssessment(assessmentId: string) {
  const session = await getStudentSession()
  if (!session) return { error: 'Sign in required.', status: 401 } as const
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(assessmentId)) return { error: 'Assessment not found.', status: 404 } as const
  const admin = createAdminClient()
  const studentId = session.studentId
  const [{ data: student }, { data: assignment }, { data: assessment }, { data: attempt }] = await Promise.all([
    admin.from('students').select('owner_id,is_active').eq('id', studentId).maybeSingle(),
    admin.from('assessment_assignments').select('id').eq('assessment_id', assessmentId).eq('student_id', studentId).maybeSingle(),
    admin.from('assessments').select('id,owner_id,paper_id,status,starts_at,ends_at,question_pdf_path').eq('id', assessmentId).maybeSingle(),
    admin.from('student_attempts').select('id,status,started_at,paused_seconds,answer_sheet_files').eq('assessment_id', assessmentId).eq('student_id', studentId).maybeSingle(),
  ])
  if (!student?.is_active || !assignment || !assessment || !attempt || assessment.owner_id !== student.owner_id) return { error: 'Assessment not found.', status: 404 } as const
  const { data: paper } = await admin.from('question_papers').select('duration_minutes').eq('id', assessment.paper_id).eq('owner_id', assessment.owner_id).maybeSingle()
  const now = Date.now()
  if (!paper || attempt.status !== 'in_progress' || !['live', 'scheduled'].includes(assessment.status)
    || (assessment.starts_at && Date.parse(assessment.starts_at) > now)
    || (assessment.ends_at && Date.parse(assessment.ends_at) <= now)
    || Date.parse(attempt.started_at) + (paper.duration_minutes * 60 + attempt.paused_seconds) * 1000 <= now) {
    return { error: 'This assessment is no longer accepting work.', status: 409 } as const
  }
  return { admin, studentId, attempt, assessment, durationMinutes: paper.duration_minutes } as const
}
