import { redirect } from 'next/navigation'
import { BookOpenCheck, LogOut } from 'lucide-react'
import Link from 'next/link'
import { createAdminClient } from '@/lib/supabase/admin'
import { getStudentSession } from '@/lib/student-session'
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

  return <main className="student-portal"><header className="student-portal-header"><Link href="/student/assessments" className="brand-lockup"><span className="brand-symbol"><BookOpenCheck size={18} /></span><span>shiksha<span className="brand-muted">.studio</span></span></Link><div><span className="student-greeting">{student.full_name}</span><Link className="text-button" href="/student/results">Results</Link><form action="/api/student/logout" method="post"><button className="text-button" type="submit"><LogOut size={14} /> Sign out</button></form></div></header><div className="student-portal-content"><span className="eyebrow">STUDENT WORKSPACE</span><h1>Your assessments</h1><p className="student-portal-intro">Assessments assigned to you by your school will appear here.</p><StudentAssessmentList assessments={available} /></div></main>
}
