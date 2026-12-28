import { educatorJson, foreignEducatorRequest, getSignedInEducator, readEducatorJson, UUID_PATTERN } from '@/lib/educator-auth'
import { indiaDate } from '@/lib/portal-time'
import { deliverPortalNotificationBatch } from '@/lib/student-push-delivery'
import { notifyStudent, type PortalNotificationKind } from '@/lib/portal-notifications'
import type { createAdminClient } from '@/lib/supabase/admin'

type Admin = ReturnType<typeof createAdminClient>
type AssessmentRow = { id: string; title: string; status: string; starts_at: string | null; ends_at: string | null }

const MISSED_STATUSES = ['live', 'scheduled', 'closed']

async function loadMissedExamOverview(admin: Admin, ownerId: string) {
  const now = Date.now()
  const { data: assessments, error } = await admin.from('assessments').select('id,title,status,starts_at,ends_at').eq('owner_id', ownerId).in('status', MISSED_STATUSES).order('created_at', { ascending: false }).limit(60)
  if (error) throw new Error('Assessments could not be loaded.')
  const rows = (assessments ?? []) as AssessmentRow[]
  const ids = rows.map(row => row.id)
  const [assignments, attempts, students, alerts] = await Promise.all([
    ids.length ? admin.from('assessment_assignments').select('assessment_id,student_id').in('assessment_id', ids) : Promise.resolve({ data: [] as { assessment_id: string; student_id: string }[] }),
    ids.length ? admin.from('student_attempts').select('assessment_id,student_id,status,submitted_at').in('assessment_id', ids) : Promise.resolve({ data: [] as { assessment_id: string; student_id: string; status: string; submitted_at: string | null }[] }),
    admin.from('students').select('id,full_name,student_id,class_level,section').eq('owner_id', ownerId).eq('is_active', true).order('class_level').order('full_name'),
    admin.from('missed_exam_alerts').select('id,assessment_id,student_id,note,sent_at,delivery_status').eq('owner_id', ownerId).order('sent_at', { ascending: false }).limit(150),
  ])
  const activeStudents = new Map((students.data ?? []).map(row => [row.id as string, row]))
  const submitted = new Set<string>()
  for (const attempt of attempts.data ?? []) {
    if (attempt.status === 'submitted' || attempt.status === 'evaluated' || attempt.submitted_at) submitted.add(`${attempt.assessment_id}:${attempt.student_id}`)
  }
  const assignmentsByAssessment = new Map<string, string[]>()
  for (const row of assignments.data ?? []) {
    const list = assignmentsByAssessment.get(row.assessment_id) ?? []
    if (activeStudents.has(row.student_id)) list.push(row.student_id)
    assignmentsByAssessment.set(row.assessment_id, list)
  }
  const alertMap = new Map<string, { sentAt: string; status: string }>()
  for (const alert of alerts.data ?? []) {
    const key = `${alert.assessment_id}:${alert.student_id}`
    if (!alertMap.has(key)) alertMap.set(key, { sentAt: alert.sent_at as string, status: alert.delivery_status as string })
  }
  const assessmentTitle = new Map(rows.map(row => [row.id, row.title]))
  const overview = rows.map(assessment => {
    const assigned = assignmentsByAssessment.get(assessment.id) ?? []
    const submittedCount = assigned.filter(studentId => submitted.has(`${assessment.id}:${studentId}`)).length
    const started = assessment.status === 'live' || assessment.status === 'closed' || !assessment.starts_at || Date.parse(assessment.starts_at) <= now
    const missing = started ? assigned.filter(studentId => !submitted.has(`${assessment.id}:${studentId}`)).map(studentId => {
      const student = activeStudents.get(studentId)!
      const alert = alertMap.get(`${assessment.id}:${studentId}`)
      return {
        id: studentId,
        fullName: student.full_name as string,
        studentId: student.student_id as string,
        classLevel: student.class_level as number,
        section: student.section as string,
        lastAlertAt: alert?.sentAt ?? null,
        lastDelivery: alert?.status ?? null,
      }
    }) : []
    return { id: assessment.id, title: assessment.title, status: assessment.status, startsAt: assessment.starts_at, endsAt: assessment.ends_at, assignedCount: assigned.length, submittedCount, started, students: missing }
  })
  const recentAlerts = (alerts.data ?? []).slice(0, 25).map(alert => ({
    id: alert.id as string,
    assessmentTitle: assessmentTitle.get(alert.assessment_id as string) ?? 'Assessment',
    studentName: (activeStudents.get(alert.student_id as string)?.full_name as string | undefined) ?? 'Student',
    note: alert.note as string,
    sentAt: alert.sent_at as string,
    deliveryStatus: alert.delivery_status as string,
  }))
  return { assessments: overview, recentAlerts }
}

export async function GET() {
  const educator = await getSignedInEducator()
  if (!educator) return educatorJson({ error: 'Sign in to manage missed-exam alerts.' }, 401)
  try { return educatorJson(await loadMissedExamOverview(educator.admin, educator.id)) }
  catch { return educatorJson({ error: 'Missed-exam data could not be loaded.' }, 503) }
}

export async function POST(request: Request) {
  if (foreignEducatorRequest(request)) return educatorJson({ error: 'Forbidden.' }, 403)
  const educator = await getSignedInEducator()
  if (!educator) return educatorJson({ error: 'Sign in to send missed-exam alerts.' }, 401)
  const body = await readEducatorJson(request)
  if (!body) return educatorJson({ error: 'Invalid request.' }, 400)
  const assessmentId = typeof body.assessmentId === 'string' ? body.assessmentId : ''
  if (!UUID_PATTERN.test(assessmentId)) return educatorJson({ error: 'Choose an assessment.' }, 400)
  const studentIds = Array.isArray(body.studentIds) ? [...new Set(body.studentIds.filter((id): id is string => typeof id === 'string' && UUID_PATTERN.test(id)))].slice(0, 100) : []
  if (!studentIds.length) return educatorJson({ error: 'Select at least one student.' }, 400)
  const note = typeof body.note === 'string' ? body.note.trim().replace(/\s+/g, ' ').slice(0, 280) : ''

  const { admin } = educator
  const { data: assessment } = await admin.from('assessments').select('id,title,status,starts_at').eq('id', assessmentId).eq('owner_id', educator.id).in('status', MISSED_STATUSES).maybeSingle()
  if (!assessment) return educatorJson({ error: 'Assessment not found.' }, 404)
  const now = Date.now()
  if (assessment.status === 'scheduled' && assessment.starts_at && Date.parse(assessment.starts_at) > now) return educatorJson({ error: 'This assessment has not started.' }, 400)
  const [assignments, students, attempts, recent] = await Promise.all([
    admin.from('assessment_assignments').select('student_id').eq('assessment_id', assessmentId).in('student_id', studentIds),
    admin.from('students').select('id').eq('owner_id', educator.id).eq('is_active', true).in('id', studentIds),
    admin.from('student_attempts').select('student_id,status,submitted_at').eq('assessment_id', assessmentId).in('student_id', studentIds),
    admin.from('student_notifications').select('student_id').eq('owner_id', educator.id).eq('kind', 'missed_exam_alert').eq('metadata->>assessment_id', assessmentId).in('student_id', studentIds).gte('created_at', new Date(now - 48 * 60 * 60 * 1000).toISOString()),
  ])
  if (assignments.error || students.error || attempts.error || recent.error) return educatorJson({ error: 'Could not check reminder eligibility.' }, 503)
  const assigned = new Set((assignments.data ?? []).map(row => row.student_id as string))
  const submitted = new Set((attempts.data ?? []).filter(row => row.submitted_at || row.status === 'submitted' || row.status === 'evaluated').map(row => row.student_id as string))
  const recentlyNotified = new Set((recent.data ?? []).map(row => row.student_id as string))
  const eligible = (students.data ?? []).filter(row => assigned.has(row.id as string) && !submitted.has(row.id as string))
  if (!eligible.length) return educatorJson({ error: 'None of the selected students is missing a submission for this assessment.' }, 400)

  const date = indiaDate()
  const summary = { sent: 0, failed: 0, alreadySentToday: 0 }
  const pushNotices: { studentId: string; notificationId: string; kind: PortalNotificationKind }[] = []
  for (const student of eligible) {
    const dedupeKey = `missed_exam:${assessmentId}:${date}`
    if (recentlyNotified.has(student.id as string)) { summary.alreadySentToday += 1; continue }
    const result = await notifyStudent(admin, {
      studentId: student.id as string,
      ownerId: educator.id,
      kind: 'missed_exam_alert',
      title: `Missed exam: ${assessment.title}`,
      body: note || `You have not submitted ${assessment.title} yet. Open your Study Desk to check what is still pending.`,
      linkHref: '/student/assessments',
      metadata: { assessment_id: assessmentId, assessment_title: assessment.title, note },
      dedupeKey,
    }, pushNotices)
    if (result.status === 'duplicate') { summary.alreadySentToday += 1; continue }
    const delivered = result.status === 'created'
    const notificationId = result.status === 'created' ? result.id : null
    if (delivered) summary.sent += 1
    else summary.failed += 1
    const { error: logError } = await admin.from('missed_exam_alerts').insert({
      owner_id: educator.id,
      assessment_id: assessmentId,
      student_id: student.id,
      note,
      notification_id: notificationId,
      delivery_status: delivered ? 'delivered' : 'failed',
    })
    if (logError && delivered) summary.failed += 1
  }
  await deliverPortalNotificationBatch(admin, pushNotices)
  return educatorJson({ ...summary, ...(await loadMissedExamOverview(admin, educator.id)) })
}
