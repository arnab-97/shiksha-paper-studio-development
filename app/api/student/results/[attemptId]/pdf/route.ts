import { z } from 'zod'
import { createAdminClient } from '@/lib/supabase/admin'
import { getStudentSession } from '@/lib/student-session'
import { resultAnalysisSchema } from '@/lib/result-analysis'

export const runtime = 'nodejs'
const privateHeaders = { 'Cache-Control': 'private, no-store' }

function unavailable(status: number, error: string) {
  return Response.json({ error }, { status, headers: privateHeaders })
}

export async function GET(_request: Request, { params }: { params: Promise<{ attemptId: string }> }) {
  const session = await getStudentSession()
  if (!session) return unavailable(401, 'Student sign-in required.')
  const attemptId = z.uuid().safeParse((await params).attemptId)
  if (!attemptId.success) return unavailable(404, 'Result not found.')

  const admin = createAdminClient()
  const [{ data: student }, { data: attempt }] = await Promise.all([
    admin.from('students').select('id,owner_id,full_name,is_active').eq('id', session.studentId).maybeSingle(),
    admin.from('student_attempts').select('id,assessment_id,score,submitted_at').eq('id', attemptId.data).eq('student_id', session.studentId).eq('status', 'evaluated').maybeSingle(),
  ])
  if (!student?.is_active || !attempt || attempt.score === null) return unavailable(404, 'Result not found.')

  const { data: assessment } = await admin.from('assessments').select('id,title,paper_id').eq('id', attempt.assessment_id).eq('owner_id', student.owner_id).eq('results_released', true).maybeSingle()
  if (!assessment) return unavailable(404, 'Result not found.')

  const [paper, questions, responses, review] = await Promise.all([
    admin.from('question_papers').select('subject,total_marks').eq('id', assessment.paper_id).eq('owner_id', student.owner_id).maybeSingle(),
    admin.from('questions').select('id,question_text,marks').eq('paper_id', assessment.paper_id).eq('owner_id', student.owner_id).eq('approval_status', 'approved').order('created_at').order('id'),
    admin.from('student_responses').select('question_id,awarded_marks,feedback').eq('attempt_id', attempt.id),
    admin.from('student_result_reviews').select('teacher_analysis,teacher_note').eq('attempt_id', attempt.id).eq('assessment_id', assessment.id).eq('owner_id', student.owner_id).eq('student_id', student.id).eq('status', 'accepted').maybeSingle(),
  ])
  if ([paper, questions, responses, review].some(result => result.error)) return unavailable(503, 'The report could not be loaded. Please try again.')
  const approved = resultAnalysisSchema.safeParse(review.data?.teacher_analysis)
  const responseByQuestion = new Map((responses.data ?? []).map(response => [response.question_id, response]))
  try {
    const { renderStudentResultPdf } = await import('@/lib/student-result-pdf')
    const pdf = await renderStudentResultPdf({
      title: assessment.title,
      studentName: student.full_name,
      subject: paper.data?.subject ?? null,
      submittedOn: attempt.submitted_at ? new Date(attempt.submitted_at).toLocaleDateString('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }) : null,
      score: Number(attempt.score),
      totalMarks: paper.data?.total_marks ?? null,
      analysis: approved.success ? approved.data : null,
      teacherNote: approved.success ? review.data?.teacher_note ?? null : null,
      questions: (questions.data ?? []).map(question => {
        const response = responseByQuestion.get(question.id)
        return { id: question.id, text: question.question_text, maximum: question.marks, awarded: response?.awarded_marks ?? null, feedback: response?.feedback ?? null }
      }),
    })
    const filename = assessment.title.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80).toLowerCase()
    return new Response(new Uint8Array(pdf), { headers: { ...privateHeaders, 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${filename || 'assessment'}-result.pdf"` } })
  } catch (error) {
    console.error('[student result PDF] Rendering failed:', error instanceof Error ? error.name : 'Unknown error')
    return unavailable(500, 'The PDF could not be prepared. Please try again.')
  }
}
