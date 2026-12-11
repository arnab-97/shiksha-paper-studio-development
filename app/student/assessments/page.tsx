import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ArrowRight, Clock3 } from 'lucide-react'
import { createAdminClient } from '@/lib/supabase/admin'
import { getStudentSession } from '@/lib/student-session'
import { StudentPortalHeader } from '../student-portal-header'
import { StudentAssessmentList } from './student-assessment-list'

export const metadata = { title: 'My assessments | shiksha.studio', description: 'View assessments assigned to you by your school.' }

export default async function StudentAssessmentsPage() {
  const session = await getStudentSession()
  if (!session) redirect('/student/login')
  const admin = createAdminClient()
  const [{ data: student }, { data: assignments }] = await Promise.all([
    admin.from('students').select('id,owner_id,full_name,is_active').eq('id', session.studentId).maybeSingle(), 
    admin.from('assessment_assignments').select('assessment_id').eq('student_id', session.studentId),
  ])
  if (!student?.is_active) redirect('/student/login')
  const assessmentIds = (assignments ?? []).map(row => row.assessment_id)
  const { data: assessments } = assessmentIds.length ? await admin.from('assessments').select('id,title,paper_id,owner_id,status,starts_at,ends_at,access_code_expires_at,results_released').in('id', assessmentIds).eq('owner_id', student.owner_id) .in('status', ['live', 'scheduled', 'closed']).order('created_at', { ascending: false }) : { data: [] as { id: string; title: string; paper_id: string; owner_id: string; status: string; starts_at: string | null; ends_at: string | null; access_code_expires_at: string | null; results_released: boolean }[] }
  const paperIds = [...new Set((assessments ?? []).map(item => item.paper_id))]
  const [{ data: papers }, { data: attempts }] = await Promise.all([
    paperIds.length ? admin.from('question_papers').select('id,owner_id,subject,class_level,duration_minutes,total_marks').in('id', paperIds).eq('owner_id', student.owner_id) : Promise.resolve({ data: [] as { id: string; owner_id: string; subject: string; class_level: number; duration_minutes: number; total_marks: number }[] }),
    admin.from('student_attempts').select('id,assessment_id,status,score,started_at,submitted_at').eq('student_id', session.studentId),
  ])
  const now = Date.now()
  const attemptByAssessment = new Map((attempts ?? []).map(attempt => [attempt.assessment_id, attempt]))
  const paperById = new Map((papers ?? []).map(paper => [paper.id, paper]))
  const ownedAssessments = (assessments ?? []).filter(assessment => paperById.has(assessment.paper_id))
  const available = ownedAssessments.filter(assessment => {
    const attempt = attemptByAssessment.get(assessment.id)
    if (attempt?.status === 'in_progress') return true
    const canStart = assessment.status === 'live' || (assessment.status === 'scheduled' && assessment.starts_at && Date.parse(assessment.starts_at) <= now)
    if (!canStart || (assessment.starts_at && Date.parse(assessment.starts_at) > now) || (assessment.ends_at && Date.parse(assessment.ends_at) <= now) || (assessment.access_code_expires_at && Date.parse(assessment.access_code_expires_at) <= now)) return false
    return true
  }).map(({ owner_id, ...assessment }) => {
    const paper = paperById.get(assessment.paper_id)
    const safePaper = paper ? { subject: paper.subject, class_level: paper.class_level, duration_minutes: paper.duration_minutes, total_marks: paper.total_marks } : null
    return { ...assessment, paper: safePaper, attempt: attemptByAssessment.get(assessment.id) ?? null }
  })

  const inProgressCount = available.filter(assessment => assessment.attempt?.status === 'in_progress').length
  const submittedCount = available.filter(assessment => assessment.attempt && assessment.attempt.status !== 'in_progress').length
  const toStartCount = available.length - inProgressCount - submittedCount
  const firstName = student.full_name.trim().split(/\s+/)[0]
  const resumeAssessment = available.find(assessment => assessment.attempt?.status === 'in_progress')

  return (
    <div className="portal-page">
      <StudentPortalHeader studentName={student.full_name} current="assessments" />
      <main id="student-main" tabIndex={-1} className="portal-container">
        <section className="portal-hero" aria-labelledby="assessments-heading">
          <div>
            <span className="portal-eyebrow">Student workspace</span>
            <h1 id="assessments-heading" className="portal-title">My assessments</h1>
            <p className="portal-lede">
              {firstName ? `Welcome back, ${firstName}. ` : 'Welcome back. '}
              {resumeAssessment ? 'You can pick up where you left off.' : toStartCount > 0 ? 'Use the access code from your teacher to start an assessment.' : 'Here’s where you’ll find assessments from your school.'}
            </p>
          </div>
          <dl className="portal-stats portal-assessment-stats" aria-label="Available assessment summary">
            <div className="portal-stat portal-stat-ready"><dt>To start</dt><dd>{toStartCount}</dd></div>
            <div className="portal-stat portal-stat-in-progress"><dt>In progress</dt><dd>{inProgressCount}</dd></div>
            <div className="portal-stat portal-stat-submitted"><dt>Submitted</dt><dd>{submittedCount}</dd></div>
          </dl>
        </section>
        {resumeAssessment && (
          <section className="portal-resume" aria-labelledby="resume-assessment-heading">
            <div className="portal-resume-info">
              <span className="portal-card-icon" aria-hidden="true"><Clock3 size={22} /></span>
              <div>
                <p className="portal-resume-label">Continue where you left off</p>
                <h2 id="resume-assessment-heading" className="portal-resume-title">{resumeAssessment.title}</h2>
                {resumeAssessment.paper && <p className="portal-card-subject">{resumeAssessment.paper.subject} · Class {resumeAssessment.paper.class_level}</p>}
              </div>
            </div>
            <Link className="portal-button" href={`/student/assessments/${resumeAssessment.id}`}>
              Resume assessment <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </section>
        )}
        <StudentAssessmentList assessments={available} />
      </main>
    </div>
  )
}
