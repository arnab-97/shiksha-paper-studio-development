import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'

const schema = z.object({
  attemptId: z.string().uuid(),
  grades: z.array(z.object({ questionId: z.string().uuid(), awardedMarks: z.number().finite().min(0), feedback: z.string().max(2000).nullable().optional() })).min(1).max(200),
}).refine(value => new Set(value.grades.map(item => item.questionId)).size === value.grades.length)

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id: assessmentId } = await context.params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 })
  const parsed = schema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Grade entries are invalid.' }, { status: 400 })

  const [{ data: assessment }, { data: attempt }] = await Promise.all([
    supabase.from('assessments').select('id,paper_id').eq('id', assessmentId).eq('owner_id', user.id).maybeSingle(),
    supabase.from('student_attempts').select('id,status').eq('id', parsed.data.attemptId).eq('assessment_id', assessmentId).maybeSingle(),
  ])
  if (!assessment || !attempt || !['submitted', 'evaluated'].includes(attempt.status)) return NextResponse.json({ error: 'Attempt not found or not ready for grading.' }, { status: 404 })
  const ids = parsed.data.grades.map(item => item.questionId)
  const [{ data: questions }, { data: existingResponses }] = await Promise.all([
    supabase.from('questions').select('id,marks').eq('paper_id', assessment.paper_id).eq('owner_id', user.id).eq('approval_status', 'approved').in('id', ids),
    supabase.from('student_responses').select('id,question_id').eq('attempt_id', attempt.id).in('question_id', ids),
  ])
  if ((questions?.length ?? 0) !== ids.length) return NextResponse.json({ error: 'One or more questions are not in this assessment.' }, { status: 400 })
  const questionById = new Map((questions ?? []).map(question => [question.id, question]))
  if (parsed.data.grades.some(item => item.awardedMarks > Number(questionById.get(item.questionId)?.marks ?? 0))) return NextResponse.json({ error: 'Awarded marks cannot exceed the question maximum.' }, { status: 400 })

  const existingByQuestion = new Map((existingResponses ?? []).map(response => [response.question_id, response.id]))
  for (const grade of parsed.data.grades) {
    const responseId = existingByQuestion.get(grade.questionId)
    const values = { awarded_marks: grade.awardedMarks, feedback: grade.feedback ?? null, updated_at: new Date().toISOString() }
    const result = responseId
      ? await supabase.from('student_responses').update(values).eq('id', responseId).eq('attempt_id', attempt.id)
      : await supabase.from('student_responses').insert({ ...values, attempt_id: attempt.id, question_id: grade.questionId, response: null })
    if (result.error) return NextResponse.json({ error: 'Grades could not be saved.' }, { status: 500 })
  }

  const [{ data: allQuestions }, { data: allResponses }] = await Promise.all([
    supabase.from('questions').select('id').eq('paper_id', assessment.paper_id).eq('owner_id', user.id).eq('approval_status', 'approved'),
    supabase.from('student_responses').select('question_id,awarded_marks').eq('attempt_id', attempt.id),
  ])
  const gradeByQuestion = new Map((allResponses ?? []).map(item => [item.question_id, item.awarded_marks]))
  const complete = (allQuestions ?? []).every(question => gradeByQuestion.get(question.id) !== null && gradeByQuestion.has(question.id))
  const score = (allQuestions ?? []).reduce((sum, question) => sum + Number(gradeByQuestion.get(question.id) ?? 0), 0)
  const { error } = await supabase.from('student_attempts').update({ score, status: complete ? 'evaluated' : 'submitted' }).eq('id', attempt.id).eq('assessment_id', assessmentId)
  if (error) return NextResponse.json({ error: 'Grades were saved, but the total could not be updated.' }, { status: 500 })
  return NextResponse.json({ saved: parsed.data.grades.length, score, complete })
}
