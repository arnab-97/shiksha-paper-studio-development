import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { awardStudentActivityReward } from '@/lib/rewards'
import { getStudentSession } from '@/lib/student-session'

const normalize = (value: unknown) => String(value ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase()

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getStudentSession()
  if (!session) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 })
  const { id } = await context.params
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Assessment not found.' }, { status: 404 })
  const admin = createAdminClient()
  const [{ data: assessment }, { data: attempt }, { data: assignment }, { data: student }] = await Promise.all([
    admin.from('assessments').select('id,owner_id,paper_id').eq('id', id).maybeSingle(), 
    admin.from('student_attempts').select('id,status,started_at,paused_seconds,answer_sheet_files').eq('assessment_id', id).eq('student_id', session.studentId).maybeSingle(),
    admin.from('assessment_assignments').select('id').eq('assessment_id', id).eq('student_id', session.studentId).maybeSingle(),
    admin.from('students').select('id,owner_id,is_active').eq('id', session.studentId).maybeSingle(),
  ])
  if (!assessment || !attempt || !assignment || !student?.is_active || assessment.owner_id !== student.owner_id) return NextResponse.json({ error: 'Assessment not found.' }, { status: 404 })
  if (attempt.status !== 'in_progress') {
    if (attempt.status === 'submitted' || attempt.status === 'evaluated') {
      try {
        await awardStudentActivityReward(admin, { studentId: student.id, ownerId: student.owner_id, eventType: 'exam-submitted', sourceId: attempt.id })
      } catch {
        return NextResponse.json({ error: 'Your assessment was submitted, but its study reward could not be recorded. Retry submission to try again.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
      }
      return NextResponse.json({ submitted: true, alreadySubmitted: true }, { headers: { 'Cache-Control': 'no-store' } })
    }
    return NextResponse.json({ error: 'This attempt has already been submitted.' }, { status: 409 })
  }
  const { data: paper } = await admin.from('question_papers').select('id,owner_id,duration_minutes').eq('id', assessment.paper_id).maybeSingle()
  if (paper?.owner_id !== assessment.owner_id) return NextResponse.json({ error: 'Assessment is unavailable.' }, { status: 404 })
  const [{ data: questions }, { data: responses }] = await Promise.all([
    admin.from('questions').select('id,question_type,options,correct_answer,marks').eq('owner_id', assessment.owner_id).eq('paper_id', assessment.paper_id).eq('approval_status', 'approved'),
    admin.from('student_responses').select('id,question_id,response').eq('attempt_id', attempt.id),
  ])
  const hasAnswerSheet = Array.isArray(attempt.answer_sheet_files) && attempt.answer_sheet_files.length > 0
  let objectiveScore = 0
  let hasManualQuestions = hasAnswerSheet
  for (const question of questions ?? []) {
    const response = responses?.find(item => item.question_id === question.id)
    const type = question.question_type.toLowerCase().replace(/[ /-]/g, '_')
    const automatic = ['multiple_choice', 'mcq', 'true_false', 'truefalse', 'fill_in_the_blank', 'fill_blank'].includes(type)
    if (!automatic || question.correct_answer === null) {
      hasManualQuestions = true
      continue
    }
    const correct = normalize(question.correct_answer)
    const responseValue = response?.response
    const responseObject = responseValue && typeof responseValue === 'object' && !Array.isArray(responseValue) ? responseValue as Record<string, unknown> : null
    const uploadedWork = Array.isArray(responseObject?.answerFiles) && responseObject.answerFiles.length > 0
    if (uploadedWork) {
      hasManualQuestions = true
      continue
    }
    const answer = normalize(typeof responseObject?.text === 'string' ? responseObject.text : responseObject ? '' : responseValue)
    if (hasAnswerSheet && !answer) continue
    const options = Array.isArray(question.options) ? question.options : []
    const selectedIndex = options.findIndex((option, index) => {
      if (typeof option === 'string') return normalize(option) === answer || String(index + 1) === answer || String.fromCharCode(65 + index).toLowerCase() === answer
      if (!option || typeof option !== 'object') return false
      const item = option as Record<string, unknown>
      return [item.value, item.id, item.label, item.text, String(index + 1), String.fromCharCode(65 + index)].some(value => normalize(value) === answer)
    })
    const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : null
    const selectedAliases = selectedOption && typeof selectedOption === 'object'
      ? [String(selectedIndex + 1), String.fromCharCode(65 + selectedIndex), ...Object.values(selectedOption as Record<string, unknown>).map(normalize)]
      : selectedIndex >= 0 ? [String(selectedIndex + 1), String.fromCharCode(65 + selectedIndex)] : []
    const awarded = correct !== '' && (answer === correct || selectedAliases.some(value => normalize(value) === correct)) ? Number(question.marks) : 0
    objectiveScore += awarded
    if (response) {
      const { error: responseError } = await admin.from('student_responses').update({ awarded_marks: awarded }).eq('id', response.id).eq('attempt_id', attempt.id)
      if (responseError) return NextResponse.json({ error: 'Your answers could not be graded. Please retry submission.' }, { status: 500 })
    }
  }
  const finalize = admin.from('student_attempts').update({ status: hasManualQuestions ? 'submitted' : 'evaluated', submitted_at: new Date().toISOString(), score: objectiveScore }).eq('id', attempt.id).eq('student_id', session.studentId).eq('status', 'in_progress')
  if (!hasAnswerSheet) finalize.eq('answer_sheet_files', '[]')
  const { data: finalized, error } = await finalize.select('id').maybeSingle()
  if (error) return NextResponse.json({ error: 'Your submission could not be finalized. Please try again.' }, { status: 500 })
  if (!finalized) return NextResponse.json({ error: 'The attempt changed while submitting. Refresh to check its status and try again if it is still open.' }, { status: 409 })
  try {
    await awardStudentActivityReward(admin, { studentId: student.id, ownerId: student.owner_id, eventType: 'exam-submitted', sourceId: attempt.id })
  } catch {
    return NextResponse.json({ error: 'Your assessment was submitted, but its study reward could not be recorded. Retry submission to try again.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
  }
  return NextResponse.json({ submitted: true, needsManualGrading: hasManualQuestions }, { headers: { 'Cache-Control': 'no-store' } })
}
