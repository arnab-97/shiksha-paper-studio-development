import 'server-only'
import { createStudentNotification } from '@/lib/portal-notifications'
import { indiaDate } from '@/lib/portal-time'
import type { createAdminClient } from '@/lib/supabase/admin'

type Admin = ReturnType<typeof createAdminClient>

export const QA_NOTIFICATION_STATES = [
  { kind: 'storybook_published', label: 'Storybook published' },
  { kind: 'daily_syllabus_fact', label: 'Daily syllabus fact' },
  { kind: 'missed_exam_alert', label: 'Missed-exam alert' },
] as const

export const QA_EXAM_SCENARIOS = [
  'Copy, cut and paste are blocked inside the exam runner.',
  'Right-click, text drag and blocked shortcuts (Ctrl/Cmd+C, V, X, A, U, S, P, F12) are recorded.',
  'Switching tabs or leaving the window raises escalating warning banners and an integrity event.',
  'Exiting fullscreen raises a warning and an integrity event.',
  'The browser back button is guarded while the exam is open.',
  'Timer expiry auto-submits once; double clicks on Submit only send one request.',
  'Daily Sprint tab switches appear in the educator Exam integrity audit.',
]

export const QA_SYLLABUS_TEMPLATE = {
  subject: 'Science',
  title: 'QA sample syllabus',
  chapters: [
    { title: 'Nutrition in Plants', topics: ['Photosynthesis', 'Stomata', 'Insectivorous plants'], learningNotes: 'Recap how leaves make food and where stomata are found.' },
    { title: 'Heat and Temperature', topics: ['Conduction', 'Convection', 'Radiation'], learningNotes: 'Use everyday examples such as a spoon in hot tea.' },
    { title: 'Acids, Bases and Salts', topics: ['Litmus test', 'Neutralisation'], learningNotes: 'Keep the focus on indicators and safe classroom examples.' },
  ],
}

export async function applyPortalFixtures(admin: Admin, ownerId: string) {
  const { data: students, error } = await admin.from('students').select('id,class_level').eq('owner_id', ownerId).eq('is_active', true).order('class_level').limit(60)
  if (error) throw new Error('QA fixtures could not read the roster.')
  if (!students?.length) return { students: 0, notifications: 0, syllabus: false }

  const date = indiaDate()
  const results = await Promise.all(students.flatMap(student => [
    createStudentNotification(admin, {
      studentId: student.id, ownerId, kind: 'storybook_published',
      title: 'New storybook published',
      body: 'A new story called “The Lantern and the Monsoon” is ready in the School Library.',
      linkHref: '/student/storybooks', metadata: { qa: true }, dedupeKey: `qa:storybook:${student.id}`,
    }),
    createStudentNotification(admin, {
      studentId: student.id, ownerId, kind: 'daily_syllabus_fact',
      title: 'Daily fact · Science',
      body: 'Plants release oxygen during photosynthesis, but they also respire day and night.',
      linkHref: '/student/assessments#daily-fact', metadata: { qa: true, fact_date: date }, dedupeKey: `qa:fact:${student.id}:${date}`,
    }),
    createStudentNotification(admin, {
      studentId: student.id, ownerId, kind: 'missed_exam_alert',
      title: 'Missed exam: QA Practice Test',
      body: 'QA Practice Test is still pending. Please complete it from your Study Desk.',
      linkHref: '/student/assessments', metadata: { qa: true }, dedupeKey: `qa:missed:${student.id}:${date}`,
    }),
  ]))

  let syllabus = false
  const classLevel = students[0].class_level as number
  const { data: existing } = await admin.from('syllabi').select('id').eq('owner_id', ownerId).eq('title', QA_SYLLABUS_TEMPLATE.title).maybeSingle()
  if (!existing) {
    const { data: created, error: syllabusError } = await admin.from('syllabi').insert({ owner_id: ownerId, class_level: classLevel, section: null, subject: QA_SYLLABUS_TEMPLATE.subject, title: QA_SYLLABUS_TEMPLATE.title, position: 99 }).select('id').maybeSingle()
    if (!syllabusError && created) {
      await admin.from('syllabus_chapters').insert(QA_SYLLABUS_TEMPLATE.chapters.map((chapter, index) => ({
        syllabus_id: created.id, title: chapter.title, topics: chapter.topics, learning_notes: chapter.learningNotes,
        target_date: new Date(Date.now() + (index + 1) * 86_400_000).toISOString().slice(0, 10), position: index,
      })))
      syllabus = true
    }
  }

  return { students: students.length, notifications: results.filter(Boolean).length, syllabus }
}
