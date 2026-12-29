import { redirect } from 'next/navigation'
import { getSprintSummary } from '@/lib/daily-sprint'
import { ensureDailyFact } from '@/lib/portal-notifications'
import { getRewardsProfile } from '@/lib/rewards'
import { createAdminClient } from '@/lib/supabase/admin'
import { getStudentSession } from '@/lib/student-session'
import { getClassmate } from '@/lib/student-classmates'
import { StudentDashboard } from './student-dashboard'

export const metadata = { title: 'My study desk | shiksha.studio', description: 'View assessments assigned to you by your school, your daily check-in, daily fact and Daily Sprint.' }

export default async function StudentAssessmentsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const params = await searchParams
  const assessmentQuery = typeof params.q === 'string' ? params.q.slice(0, 80) : ''
  const session = await getStudentSession()
  if (!session) redirect('/student/login')
  const admin = createAdminClient()
  const [{ data: student }, { data: assignments }] = await Promise.all([
    admin.from('students').select('id,owner_id,full_name,class_level,is_active').eq('id', session.studentId).maybeSingle(),
    admin.from('assessment_assignments').select('assessment_id').eq('student_id', session.studentId),
  ])
  if (!student?.is_active) redirect('/student/login')
  const assessmentIds = (assignments ?? []).map(row => row.assessment_id)
  const { data: assessments } = assessmentIds.length ? await admin.from('assessments').select('id,title,paper_id,owner_id,status,starts_at,ends_at,access_code_expires_at,results_released').in('id', assessmentIds).eq('owner_id', student.owner_id).in('status', ['live', 'scheduled', 'closed']).order('created_at', { ascending: false }) : { data: [] as { id: string; title: string; paper_id: string; owner_id: string; status: string; starts_at: string | null; ends_at: string | null; access_code_expires_at: string | null; results_released: boolean }[] }
  const paperIds = [...new Set((assessments ?? []).map(item => item.paper_id))]
  const [{ data: papers }, { data: attempts }] = await Promise.all([
    paperIds.length ? admin.from('question_papers').select('id,owner_id,subject,class_level,duration_minutes,total_marks').in('id', paperIds).eq('owner_id', student.owner_id) : Promise.resolve({ data: [] as { id: string; owner_id: string; subject: string; class_level: number; duration_minutes: number; total_marks: number }[] }),
    admin.from('student_attempts').select('id,assessment_id,status,score,started_at,submitted_at').eq('student_id', session.studentId),
  ])
  const now = Date.now()
  const attemptByAssessment = new Map((attempts ?? []).map(attempt => [attempt.assessment_id, attempt]))
  const paperById = new Map((papers ?? []).map(paper => [paper.id, paper]))
  const ownedAssessments = (assessments ?? []).filter(assessment => paperById.has(assessment.paper_id))
  const listed = [
    ...ownedAssessments.filter(assessment => {
      const attempt = attemptByAssessment.get(assessment.id)
      if (attempt) return true
      const canStart = assessment.status === 'live' || (assessment.status === 'scheduled' && assessment.starts_at && Date.parse(assessment.starts_at) <= now)
      if (!canStart || (assessment.starts_at && Date.parse(assessment.starts_at) > now) || (assessment.ends_at && Date.parse(assessment.ends_at) <= now) || (assessment.access_code_expires_at && Date.parse(assessment.access_code_expires_at) <= now)) return false
      return true
    }).map(assessment => ({ assessment, missed: false })),
    ...ownedAssessments.filter(assessment => !attemptByAssessment.has(assessment.id) && (assessment.status === 'closed' || Boolean(assessment.ends_at && Date.parse(assessment.ends_at) <= now))).map(assessment => ({ assessment, missed: true })),
  ]
  const available = listed.map(({ assessment: { owner_id, ...assessment }, missed }) => {
    const paper = paperById.get(assessment.paper_id)
    const safePaper = paper ? { subject: paper.subject, class_level: paper.class_level, duration_minutes: paper.duration_minutes, total_marks: paper.total_marks } : null
    return { ...assessment, paper: safePaper, attempt: attemptByAssessment.get(assessment.id) ?? null, ...(missed ? { missed: true } : {}) }
  })

  const [fact, sprint, rewards, monthly] = await Promise.all([
    ensureDailyFact(admin, { ownerId: student.owner_id, classLevel: student.class_level, studentId: student.id }).catch(() => null),
    getSprintSummary(admin, { id: student.id, owner_id: student.owner_id, class_level: student.class_level }).catch(() => ({ ready: false as const, date: '', submitted: false, nextPreview: null })),
    getRewardsProfile(admin, student.id, student.owner_id).catch(() => null),
    getClassmate(student.id, student.id).catch(() => null),
  ])
  const dailyFact = fact ? { subject: fact.subject, fact: fact.fact, source: fact.source, date: fact.date } : null
  const { xp = 0, stars = 0, currentStreak = 0, checkedInToday = false, level = 1, levelXp = 0 } = rewards ?? {}
  const deskRewards = { xp, stars, currentStreak, checkedInToday, level, levelXp, monthly: monthly ? { xp: monthly.xp, stars: monthly.stars } : null, equippedFrame: rewards?.equipped.frame ?? 'frame-slate' }

  return <StudentDashboard studentId={student.id} studentName={student.full_name} assessments={available} date={new Date(now)} rewards={deskRewards} dailyFact={dailyFact} sprint={sprint} assessmentQuery={assessmentQuery} />
}
