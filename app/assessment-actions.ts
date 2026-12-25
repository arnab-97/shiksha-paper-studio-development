'use server'

import { createHash, randomBytes } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { awardStudentActivityReward } from '@/lib/rewards'
import { start } from 'workflow/api'
import { deliverStudentRelease } from '@/workflows/student-release-push'

async function queueReleaseAlerts(assessmentId: string, kind: 'exam' | 'result') {
  try { await start(deliverStudentRelease, [assessmentId, kind]) }
  catch { console.error('Student device alerts could not be queued.', { assessmentId, kind }) }
}

const uuidPattern = /^[0-9a-f-]{36}$/i
const hashCode = (value: string) => createHash('sha256').update(value.trim().toUpperCase()).digest('hex')

async function educator() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  return { supabase, user }
}

export async function createAssessment(_state: { error?: string; success?: boolean }, formData: FormData) {
  const { supabase, user } = await educator()
  const paperId = String(formData.get('paper_id') ?? '')
  const title = String(formData.get('title') ?? '').trim()
  const startsAtValue = String(formData.get('starts_at') ?? '')
  const endsAtValue = String(formData.get('ends_at') ?? '')
  const startsAt = startsAtValue ? new Date(startsAtValue) : null
  const endsAt = endsAtValue ? new Date(endsAtValue) : null
  if (!uuidPattern.test(paperId) || title.length < 2 || title.length > 160) return { error: 'Choose an approved paper and enter a valid title.' }
  if ((startsAt && !Number.isFinite(startsAt.getTime())) || (endsAt && !Number.isFinite(endsAt.getTime())) || (startsAt && startsAt.getTime() <= Date.now()) || (endsAt && endsAt.getTime() <= Date.now()) || (startsAt && endsAt && startsAt >= endsAt)) return { error: 'Choose a valid future assessment window.' }

  const [{ data: paper }, { count: approvedCount, error: questionError }] = await Promise.all([
    supabase.from('question_papers').select('id,status').eq('id', paperId).eq('owner_id', user.id).maybeSingle(),
    supabase.from('questions').select('id', { count: 'exact', head: true }).eq('paper_id', paperId).eq('owner_id', user.id).eq('approval_status', 'approved'),
  ])
  if (!paper || paper.status !== 'approved' || questionError || !approvedCount) return { error: 'Only a paper with educator-approved questions can become an online assessment.' }
  const { error } = await supabase.from('assessments').insert({ owner_id: user.id, paper_id: paperId, title, mode: 'online', status: 'draft', starts_at: startsAt?.toISOString() ?? null, ends_at: endsAt?.toISOString() ?? null })
  if (error) return { error: 'The assessment could not be created. Please try again.' }
  revalidatePath('/')
  return { success: true }
}

export async function createStudentAssessment(_state: { error?: string; success?: boolean; assessmentId?: string; studentName?: string }, formData: FormData) {
  const { supabase, user } = await educator()
  const paperId = String(formData.get('paper_id') ?? '')
  const studentId = String(formData.get('student_id') ?? '')
  const title = String(formData.get('title') ?? '').trim()
  const startsAtValue = String(formData.get('starts_at') ?? '')
  const endsAtValue = String(formData.get('ends_at') ?? '')
  const startsAt = startsAtValue ? new Date(startsAtValue) : null
  const endsAt = endsAtValue ? new Date(endsAtValue) : null

  if (!uuidPattern.test(paperId) || !uuidPattern.test(studentId) || title.length < 2 || title.length > 160) return { error: 'Choose a student and enter a valid exam title.' }
  if ((startsAt && (!Number.isFinite(startsAt.getTime()) || startsAt.getTime() <= Date.now())) || (endsAt && (!Number.isFinite(endsAt.getTime()) || endsAt.getTime() <= Date.now())) || (startsAt && endsAt && startsAt >= endsAt)) return { error: 'Choose a valid future exam window.' }

  const { data: paper } = await supabase.from('question_papers').select('id,status,class_level').eq('id', paperId).eq('owner_id', user.id).maybeSingle()
  if (!paper || paper.status !== 'approved') return { error: 'Approve the paper and all its questions before creating an exam.' }
  const [{ count: approvedCount, error: questionError }, { data: student }] = await Promise.all([
    supabase.from('questions').select('id', { count: 'exact', head: true }).eq('paper_id', paperId).eq('owner_id', user.id).eq('approval_status', 'approved'),
    supabase.from('students').select('id,full_name,class_level,is_active').eq('id', studentId).eq('owner_id', user.id).maybeSingle(),
  ])
  if (questionError || !approvedCount) return { error: 'This paper needs approved questions before it can become an exam.' }
  if (!student?.is_active || Number(student.class_level) !== Number(paper.class_level)) return { error: 'Choose an active student in this paper’s class.' }

  const { data: assessment, error: assessmentError } = await supabase.from('assessments').insert({
    owner_id: user.id,
    paper_id: paperId,
    title,
    mode: 'online',
    status: 'draft',
    starts_at: startsAt?.toISOString() ?? null,
    ends_at: endsAt?.toISOString() ?? null,
  }).select('id').single()
  if (assessmentError || !assessment) return { error: 'The exam draft could not be created. Please try again.' }

  const { error: assignmentError } = await supabase.from('assessment_assignments').insert({ assessment_id: assessment.id, student_id: student.id, assigned_by: user.id })
  if (assignmentError) {
    const { error: rollbackError } = await supabase.from('assessments').delete().eq('id', assessment.id).eq('owner_id', user.id)
    revalidatePath('/')
    return { error: rollbackError ? 'The student assignment failed and the draft could not be removed. Find it in Online assessments and retry the assignment.' : 'The exam could not be assigned to this student. No draft was kept; please retry.' }
  }

  revalidatePath('/')
  revalidatePath(`/papers/${paperId}`)
  return { success: true, assessmentId: assessment.id, studentName: student.full_name }
}

export async function createAssessmentAccessCode(_state: { error?: string; code?: string; assessmentId?: string }, formData: FormData) {
  const { supabase, user } = await educator()
  const assessmentId = String(formData.get('assessment_id') ?? '')
  const expiresAtRaw = String(formData.get('expires_at') ?? '')
  const expiresAt = expiresAtRaw ? new Date(expiresAtRaw) : null
  if (!uuidPattern.test(assessmentId) || (expiresAt && (!Number.isFinite(expiresAt.getTime()) || expiresAt.getTime() <= Date.now()))) return { error: 'Choose a future code expiry time.' }

  const code = randomBytes(8).toString('base64url').toUpperCase()
  const { data, error } = await supabase.from('assessments').update({ access_code_hash: hashCode(code), access_code_expires_at: expiresAt?.toISOString() ?? null }).eq('id', assessmentId).eq('owner_id', user.id).in('status', ['draft', 'scheduled', 'live']).select('id').maybeSingle()
  if (error || !data) return { error: 'The access code could not be created.' }
  revalidatePath('/')
  return { code, assessmentId }
}

export async function assignStudents(_state: { error?: string; success?: string }, formData: FormData) {
  const { supabase, user } = await educator()
  const assessmentId = String(formData.get('assessment_id') ?? '')
  const studentIds = [...new Set(formData.getAll('student_id').map(String))]
  if (!uuidPattern.test(assessmentId) || !studentIds.length || studentIds.length > 500 || studentIds.some(id => !uuidPattern.test(id))) return { error: 'Select at least one student to assign.' }

  const [{ data: assessment }, { data: students }] = await Promise.all([
    supabase.from('assessments').select('id,paper_id,status').eq('id', assessmentId).eq('owner_id', user.id).maybeSingle(),
    supabase.from('students').select('id,is_active,owner_id,class_level').eq('owner_id', user.id).in('id', studentIds),
  ])
  if (!assessment || !students || students.length !== studentIds.length || students.some(student => !student.is_active)) return { error: 'One or more selected students are no longer eligible.' }
  if (assessment.status === 'closed') return { error: 'Closed assessments cannot receive new students.' }
  const { data: paper } = await supabase.from('question_papers').select('class_level').eq('id', assessment.paper_id).eq('owner_id', user.id).maybeSingle()
  if (!paper || students.some(student => student.class_level !== paper.class_level)) return { error: 'Students must be active and in the paper class.' }
  const { error } = await supabase.from('assessment_assignments').upsert(studentIds.map(student_id => ({ assessment_id: assessmentId, student_id, assigned_by: user.id })), { onConflict: 'assessment_id,student_id', ignoreDuplicates: true })
  if (error) return { error: 'Students could not be assigned. Please try again.' }
  if (assessment.status === 'live' || assessment.status === 'scheduled') await queueReleaseAlerts(assessmentId, 'exam')
  revalidatePath('/')
  return { success: `${studentIds.length} student${studentIds.length === 1 ? '' : 's'} assigned.` }
}

export async function publishAssessment(formData: FormData): Promise<{ error?: string; success?: string }> {
  const { supabase, user } = await educator()
  const assessmentId = String(formData.get('assessment_id') ?? '')
  if (!uuidPattern.test(assessmentId)) return { error: 'This assessment could not be identified. Refresh and try again.' }

  const { data: assessment, error: assessmentError } = await supabase.from('assessments').select('id,paper_id,access_code_hash,access_code_expires_at,starts_at,ends_at,status').eq('id', assessmentId).eq('owner_id', user.id).maybeSingle()
  if (assessmentError) return { error: 'Could not verify this assessment. Refresh and try again.' }
  if (!assessment || assessment.status !== 'draft') return { error: 'Only an assessment draft can be published.' }
  if (!assessment.access_code_hash) return { error: 'Generate an access code before publishing.' }

  const now = Date.now()
  const opensAt = assessment.starts_at ? Date.parse(assessment.starts_at) : now
  const closesAt = assessment.ends_at ? Date.parse(assessment.ends_at) : null
  const codeExpiresAt = assessment.access_code_expires_at ? Date.parse(assessment.access_code_expires_at) : null
  if (closesAt !== null && closesAt <= now) return { error: 'The closing time has already passed. Update the assessment window first.' }
  if (closesAt !== null && closesAt <= opensAt) return { error: 'The closing time must be after the opening time.' }
  if (codeExpiresAt !== null && codeExpiresAt <= opensAt) return { error: 'The access code expires before this assessment opens. Generate a later expiry.' }

  const [{ count: assignmentCount, error: assignmentsError }, { count: questionCount, error: questionsError }, { data: paper, error: paperError }] = await Promise.all([
    supabase.from('assessment_assignments').select('id', { count: 'exact', head: true }).eq('assessment_id', assessmentId),
    supabase.from('questions').select('id', { count: 'exact', head: true }).eq('paper_id', assessment.paper_id).eq('owner_id', user.id).eq('approval_status', 'approved'),
    supabase.from('question_papers').select('status').eq('id', assessment.paper_id).eq('owner_id', user.id).maybeSingle(),
  ])
  if (assignmentsError || questionsError || paperError) return { error: 'Could not verify the paper or student assignments. Refresh and try again.' }
  if (!assignmentCount) return { error: 'Assign at least one student before publishing.' }
  if (!questionCount || paper?.status !== 'approved') return { error: 'The paper must be approved and contain approved questions before publishing.' }

  const scheduled = Boolean(assessment.starts_at && opensAt > now)
  const { data: published, error: publishError } = await supabase.from('assessments').update({ status: scheduled ? 'scheduled' : 'live' }).eq('id', assessmentId).eq('owner_id', user.id).eq('status', 'draft').select('id').maybeSingle()
  if (publishError) return { error: 'The assessment could not be published. Refresh and try again.' }
  if (!published) return { error: 'This assessment was already updated. Refresh to see its current status.' }

  await queueReleaseAlerts(assessmentId, 'exam')
  revalidatePath('/')
  revalidatePath(`/assessments/${assessmentId}/results`)
  return { success: `Assessment published to ${assignmentCount} assigned student${assignmentCount === 1 ? '' : 's'}.` }
}

export async function closeAssessment(formData: FormData) {
  const { supabase, user } = await educator()
  const id = String(formData.get('assessment_id') ?? '')
  if (!uuidPattern.test(id)) return
  await supabase.from('assessments').update({ status: 'closed', access_code_hash: null }).eq('id', id).eq('owner_id', user.id)
  revalidatePath('/')
}

export async function releaseAssessmentResults(formData: FormData): Promise<{ error?: string; success?: boolean }> {
  const { supabase, user } = await educator()
  const id = String(formData.get('assessment_id') ?? '')
  if (!uuidPattern.test(id)) return { error: 'This assessment could not be identified. Refresh and try again.' }
  const { data: assessment, error: assessmentError } = await supabase.from('assessments').select('id,paper_id,results_released').eq('id', id).eq('owner_id', user.id).eq('status', 'closed').maybeSingle()
  if (assessmentError) return { error: 'Could not verify the assessment. Refresh and try again.' }
  if (!assessment) return { error: 'Close the assessment before releasing results.' }
  const { data: attempts, error: attemptsError } = await supabase.from('student_attempts').select('id,student_id,status,score').eq('assessment_id', id)
  if (attemptsError) return { error: 'Could not verify attempt grading. Refresh and try again.' }
  if (!attempts?.length) return { error: 'There are no student attempts to release yet.' }
  const ungradedCount = attempts.filter(attempt => attempt.status !== 'evaluated').length
  if (ungradedCount) return { error: `${ungradedCount} attempt${ungradedCount === 1 ? ' still needs' : 's still need'} grading before results can be released.` }

  let firstRelease = false
  if (!assessment.results_released) {
    const { data: released, error: releaseError } = await supabase.from('assessments').update({ results_released: true }).eq('id', id).eq('owner_id', user.id).eq('status', 'closed').eq('results_released', false).select('id').maybeSingle()
    if (releaseError) return { error: 'Results could not be released. Refresh and try again.' }
    firstRelease = Boolean(released)
    if (firstRelease) await queueReleaseAlerts(id, 'result')
  }

  const admin = createAdminClient()
  const { data: questions, error: questionsError } = await admin.from('questions').select('marks').eq('paper_id', assessment.paper_id).eq('owner_id', user.id).eq('approval_status', 'approved')
  if (questionsError) return { error: 'Results are released, but study rewards could not be checked. Retry this action to finish.' }
  const totalMarks = (questions ?? []).reduce((total, question) => total + Number(question.marks ?? 0), 0)
  const strongAttempts = totalMarks > 0
    ? attempts.filter(attempt => attempt.status === 'evaluated' && attempt.student_id && attempt.score !== null && Number(attempt.score) >= totalMarks * 0.8)
    : []
  const rewardResults = await Promise.allSettled(strongAttempts.map(attempt => awardStudentActivityReward(admin, {
    studentId: attempt.student_id,
    ownerId: user.id,
    eventType: 'exam-strong-score',
    sourceId: attempt.id,
  })))
  if (rewardResults.some(result => result.status === 'rejected')) {
    return { error: 'Results are released, but some study rewards could not be saved. Retry this action to finish.' }
  }

  revalidatePath('/')
  revalidatePath(`/assessments/${id}/results`)
  revalidatePath('/student/results')
  return { success: true }
}
