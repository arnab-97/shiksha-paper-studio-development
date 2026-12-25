import 'server-only'
import type { createAdminClient } from '@/lib/supabase/admin'

type Admin = ReturnType<typeof createAdminClient>

export const INTEGRITY_EVENTS = {
  tab_hidden: { label: 'Left exam tab', severity: 'warning' },
  window_blur: { label: 'Window lost focus', severity: 'info' },
  fullscreen_exit: { label: 'Exited fullscreen', severity: 'warning' },
  copy_blocked: { label: 'Copy attempt blocked', severity: 'info' },
  cut_blocked: { label: 'Cut attempt blocked', severity: 'info' },
  paste_blocked: { label: 'Paste attempt blocked', severity: 'warning' },
  context_menu_blocked: { label: 'Right-click blocked', severity: 'info' },
  shortcut_blocked: { label: 'Blocked keyboard shortcut', severity: 'info' },
  back_blocked: { label: 'Back navigation blocked', severity: 'warning' },
  offline: { label: 'Connection lost during exam', severity: 'warning' },
  auto_submit: { label: 'Auto-submitted on timer expiry', severity: 'info' },
} as const

export type IntegrityKind = keyof typeof INTEGRITY_EVENTS

export function isIntegrityKind(value: unknown): value is IntegrityKind {
  return typeof value === 'string' && value in INTEGRITY_EVENTS
}

export async function recordIntegrityEvent(admin: Admin, input: {
  ownerId: string
  studentId: string
  assessmentId?: string | null
  sprintAttemptId?: string | null
  kind: IntegrityKind
  detail?: string | null
}) {
  const preset = INTEGRITY_EVENTS[input.kind]
  const { error } = await admin.from('exam_integrity_events').insert({
    owner_id: input.ownerId,
    student_id: input.studentId,
    assessment_id: input.assessmentId ?? null,
    sprint_attempt_id: input.sprintAttemptId ?? null,
    kind: input.kind,
    severity: preset.severity,
    detail: input.detail?.slice(0, 240) ?? null,
  })
  return !error
}

export type IntegrityEventRow = {
  id: string
  kind: string
  severity: 'info' | 'warning' | 'critical'
  detail: string | null
  occurred_at: string
  student_id: string
  assessment_id: string | null
  sprint_attempt_id: string | null
}

export async function listIntegrityEvents(admin: Admin, ownerId: string, limit = 120) {
  const { data, error } = await admin
    .from('exam_integrity_events')
    .select('id,kind,severity,detail,occurred_at,student_id,assessment_id,sprint_attempt_id')
    .eq('owner_id', ownerId)
    .order('occurred_at', { ascending: false })
    .limit(limit)
  if (error) throw new Error('Integrity events could not be loaded.')
  const events = (data ?? []) as IntegrityEventRow[]
  const studentIds = [...new Set(events.map(event => event.student_id))]
  const assessmentIds = [...new Set(events.map(event => event.assessment_id).filter((id): id is string => !!id))]
  const [{ data: students }, { data: assessments }] = await Promise.all([
    studentIds.length ? admin.from('students').select('id,full_name,class_level').in('id', studentIds) : Promise.resolve({ data: [] as { id: string; full_name: string; class_level: number }[] }),
    assessmentIds.length ? admin.from('assessments').select('id,title').in('id', assessmentIds) : Promise.resolve({ data: [] as { id: string; title: string }[] }),
  ])
  const studentName = new Map((students ?? []).map(row => [row.id, { name: row.full_name, classLevel: row.class_level }]))
  const assessmentTitle = new Map((assessments ?? []).map(row => [row.id, row.title]))
  return events.map(event => ({
    ...event,
    studentName: studentName.get(event.student_id)?.name ?? 'Student',
    classLevel: studentName.get(event.student_id)?.classLevel ?? null,
    assessmentTitle: event.assessment_id ? assessmentTitle.get(event.assessment_id) ?? 'Assessment' : null,
    sprint: Boolean(event.sprint_attempt_id),
  }))
}
