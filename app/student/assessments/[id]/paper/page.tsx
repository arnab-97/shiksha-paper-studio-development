import Link from 'next/link'
import { ArrowLeft, ExternalLink, FileText } from 'lucide-react'
import { notFound, redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { getStudentSession } from '@/lib/student-session'
import { PrintableAssessment } from '@/app/assessments/[id]/paper/printable-assessment'

type Props = { params: Promise<{ id: string }> }

export default async function StudentPrintableAssessmentPage({ params }: Props) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const session = await getStudentSession()
  if (!session) redirect('/student/login')

  const admin = createAdminClient()
  const [{ data: student }, { data: assessment }, { data: assignment }, { data: attempt }] = await Promise.all([
    admin.from('students').select('id,owner_id,is_active').eq('id', session.studentId).maybeSingle(),
    admin.from('assessments').select('id,title,paper_id,owner_id,question_pdf_path').eq('id', id).maybeSingle(),
    admin.from('assessment_assignments').select('id').eq('assessment_id', id).eq('student_id', session.studentId).maybeSingle(),
    admin.from('student_attempts').select('status').eq('assessment_id', id).eq('student_id', session.studentId).maybeSingle(),
  ])
  if (!student?.is_active) redirect('/student/login')
  if (!assessment || !assignment || attempt?.status !== 'in_progress' || assessment.owner_id !== student.owner_id) notFound()

  const [{ data: paper }, { data: questions }] = await Promise.all([
    admin.from('question_papers').select('subject,class_level,exam_type,duration_minutes,total_marks,owner_id').eq('id', assessment.paper_id).maybeSingle(),
    admin.from('questions').select('id,question_text,question_type,options,marks').eq('paper_id', assessment.paper_id).eq('owner_id', assessment.owner_id).eq('approval_status', 'approved').order('created_at', { ascending: true }),
  ])
  if (!paper || paper.owner_id !== assessment.owner_id || !questions?.length) notFound()

  const expectedPrefix = `${assessment.owner_id}/assessment-question-papers/${assessment.id}/`
  if (assessment.question_pdf_path?.startsWith(expectedPrefix)) {
    const { data: signedFile } = await admin.storage.from('school-textbooks').createSignedUrl(assessment.question_pdf_path, 60 * 60)
    if (signedFile?.signedUrl) {
      return <main className="student-source-pdf-page">
        <header className="student-source-pdf-toolbar">
          <Link className="back-link" href={`/student/assessments/${id}`}><ArrowLeft size={15} /> Return to assessment</Link>
          <span><FileText size={15} /> Original question paper</span>
          <a className="primary-button" href={signedFile.signedUrl} target="_blank" rel="noreferrer"><ExternalLink size={14} /> Open / download PDF</a>
        </header>
        <iframe className="student-source-pdf-frame" src={signedFile.signedUrl} title={`Original question paper: ${assessment.title}`} />
      </main>
    }
  }

  return <PrintableAssessment
    title={assessment.title}
    subject={paper.subject}
    classLevel={paper.class_level}
    examType={paper.exam_type}
    durationMinutes={paper.duration_minutes}
    totalMarks={paper.total_marks}
    questions={questions}
    backHref={`/student/assessments/${id}`}
    backLabel="Return to assessment"
  />
}
