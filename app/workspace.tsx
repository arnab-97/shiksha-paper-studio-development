'use client'

import { useActionState, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { BookOpen, BrainCircuit, Check, ChevronDown, CircleHelp, Clock3, FileCheck2, FilePlus2, FileText, GraduationCap, Library, PencilRuler, Plus, Search, Settings2, Share2, ShieldCheck, Users, X } from 'lucide-react'
import { EducatorShell, sectionHref, workspaceNavigation } from './educator-shell'
import { StudyDeskArt } from './study-desk-art'
import dynamic from 'next/dynamic'
import { createPaper, createStudent, deleteStudent, resetStudentPassword, setStudentActive, updateStudent } from './actions'
import type { SharedResource } from './shared-resources-manager'

function SectionLoading({ label }: { label: string }) {
  return <div className="module-card" role="status"><p className="assessment-subtle" style={{ margin: 0 }}>{label}</p></div>
}

// Section tools load on demand so the workspace overview stays light.
const TextbookUpload = dynamic(() => import('./textbook-upload').then(module => module.TextbookUpload), { ssr: false, loading: () => <SectionLoading label="Opening textbook upload…" /> })
const ParseTextbookButton = dynamic(() => import('./parse-textbook-button').then(module => module.ParseTextbookButton), { ssr: false, loading: () => <span className="assessment-subtle">Loading…</span> })
const RecordDeleteButton = dynamic(() => import('./record-delete-button').then(module => module.RecordDeleteButton), { ssr: false, loading: () => <span className="assessment-subtle">Loading…</span> })
const AiConnectionCheck = dynamic(() => import('./ai-connection-check').then(module => module.AiConnectionCheck), { ssr: false, loading: () => <SectionLoading label="Checking the AI connection…" /> })
const GeminiKeySettings = dynamic(() => import('./gemini-key-settings').then(module => module.GeminiKeySettings), { ssr: false, loading: () => <SectionLoading label="Loading AI settings…" /> })
const CommunityReviewSettings = dynamic(() => import('@/components/community/review-settings').then(module => module.CommunityReviewSettings), { ssr: false, loading: () => <SectionLoading label="Loading Study Circle settings…" /> })
const AssessmentManagement = dynamic(() => import('./assessment-management').then(module => module.AssessmentManagement), { ssr: false, loading: () => <SectionLoading label="Loading assessments…" /> })
const SharedResourcesManager = dynamic(() => import('./shared-resources-manager').then(module => module.SharedResourcesManager), { ssr: false, loading: () => <SectionLoading label="Loading shared resources…" /> })
const StorybookModeration = dynamic(() => import('./storybook-moderation').then(module => module.StorybookModeration), { ssr: false, loading: () => <SectionLoading label="Loading Storybook moderation…" /> })
const StorybookRosterCredits = dynamic(() => import('./storybook-roster-credits').then(module => module.StorybookRosterCredits), { ssr: false, loading: () => <SectionLoading label="Loading Storybook credits…" /> })
const SyllabusManager = dynamic(() => import('./educator-syllabus-manager').then(module => module.SyllabusManager), { ssr: false, loading: () => <SectionLoading label="Loading syllabus manager…" /> })
const MissedExamAlerts = dynamic(() => import('./educator-missed-exam-alerts').then(module => module.MissedExamAlerts), { ssr: false, loading: () => <SectionLoading label="Loading missed-exam alerts…" /> })
const DailySprintPanel = dynamic(() => import('./educator-daily-sprint').then(module => module.DailySprintPanel), { ssr: false, loading: () => <SectionLoading label="Loading Daily Sprint…" /> })
const IntegrityAudit = dynamic(() => import('./educator-integrity-audit').then(module => module.IntegrityAudit), { ssr: false, loading: () => <SectionLoading label="Loading exam integrity…" /> })
const QaFixturesPanel = dynamic(() => import('./educator-qa-fixtures').then(module => module.QaFixturesPanel), { ssr: false, loading: () => <SectionLoading label="Loading QA fixtures…" /> })

type Paper = { id: string; title: string; subject: string; class_level: number; total_marks: number; status: string; question_count: number; created_at: string }
type Textbook = { id: string; title: string; subject: string; class_level: number; status: string; page_count: number; created_at: string }
type Student = { id: string; student_id: string; full_name: string; class_level: number; section: string; email: string | null; is_active: boolean; created_at: string }
type Assessment = { id: string; title: string; paper_id: string; paper_title: string; status: string; starts_at: string | null; ends_at: string | null; access_code_expires_at: string | null; has_access_code: boolean; results_released: boolean; created_at: string; question_pdf_path: string | null; assignment_count: number; assigned_student_ids: string[]; attempts_count: number; paper_class_level: number | null }
type Props = { email: string; papers: Paper[]; papersCount: number; paperLibrary: Paper[]; paperLibraryCount: number; paperLibraryError: boolean; paperPage: number; paperPageCount: number; paperQuery: string; paperClass: string; paperStatus: string; approvedPapers: { id: string; title: string; class_level: number; status: string }[]; textbooks: Textbook[]; students: Student[]; studentsCount: number; assessmentsCount: number; assessments: Assessment[]; sharedResources: SharedResource[] }
type FormState = { error?: string; success?: boolean }

const initialState: FormState = {}
const workspaceTimeZone = 'Asia/Kolkata'

function paperPageHref(page: number, filters: { paperQuery: string; paperClass: string; paperStatus: string }) {
  const params = new URLSearchParams({ section: 'Question papers', paperPage: String(page) })
  if (filters.paperQuery) params.set('paperQuery', filters.paperQuery)
  if (filters.paperClass) params.set('paperClass', filters.paperClass)
  if (filters.paperStatus) params.set('paperStatus', filters.paperStatus)
  return `/?${params.toString()}`
}

function assessmentSectionHref(id: string) {
  return `${sectionHref('Online assessments')}#assessment-${id}`
}

function CreatePaperForm({ onClose }: { onClose: () => void }) {
  const [state, action, pending] = useActionState(async (_state: FormState, formData: FormData) => {
    const result = await createPaper(formData)
    return result
  }, initialState)

  if (state.success) return <div className="modal-success"><span className="success-icon"><Check size={22} /></span><h3>Draft saved</h3><p>Your paper is in drafts. Add your source material and question blueprint before generating.</p><button className="primary-button" onClick={onClose}>Back to workspace</button></div>

  return <form action={action} className="paper-form">
    <div className="form-grid">
      <label className="form-field wide">Paper name<input name="title" required placeholder="e.g. Mathematics · Unit Test 2" /></label>
      <label className="form-field">Education board<select name="board" defaultValue="CBSE"><option>CBSE</option><option>ICSE</option><option>WBBSE</option><option>WBCHSE</option><option>Maharashtra Board</option><option>Other</option></select></label>
      <label className="form-field">Class<select name="class_level" defaultValue="8">{Array.from({ length: 12 }, (_, index) => <option key={index + 1} value={index + 1}>Class {index + 1}</option>)}</select></label>
      <label className="form-field">Subject<select name="subject" defaultValue="Mathematics"><option>Mathematics</option><option>Science</option><option>English</option><option>Hindi</option><option>Bengali</option><option>Social Science</option><option>Physics</option><option>Chemistry</option><option>Biology</option><option>Other</option></select></label>
      <label className="form-field">Examination type<select name="exam_type" defaultValue="Unit Test"><option>Class Test</option><option>Weekly Test</option><option>Unit Test</option><option>Half-Yearly</option><option>Annual Examination</option><option>Practice Quiz</option></select></label>
      <label className="form-field">Duration (minutes)<input name="duration_minutes" type="number" min="1" max="1440" defaultValue="60" required /></label>
    </div>
    <div className="draft-note"><ShieldCheck size={16} /><span>This creates a private draft only. Nothing is generated or published until you review it.</span></div>
    {state.error && <p className="form-error" role="alert">{state.error}</p>}
    <div className="modal-actions"><button className="secondary-button" type="button" onClick={onClose}>Cancel</button><button className="primary-button" type="submit" disabled={pending}>{pending ? 'Saving…' : 'Save draft'} <ArrowIcon /></button></div>
  </form>
}

function ArrowIcon() { return <span aria-hidden="true">→</span> }

export function EducatorWorkspace({ community, communityMemberKey, email, papers, papersCount, paperLibrary, paperLibraryCount, paperLibraryError, paperPage, paperPageCount, paperQuery, paperClass, paperStatus, approvedPapers, textbooks, students, studentsCount, assessmentsCount, assessments, sharedResources }: Props & { community: boolean; communityMemberKey: string | null }) {
  const searchParams = useSearchParams()
  const requestedSection = searchParams.get('section')
  const active = workspaceNavigation.find(item => item.label === requestedSection)?.label ?? 'Overview'
  const [modalOpen, setModalOpen] = useState(false)
  const assessmentsNeedingAttention = assessments.filter(assessment => assessment.status === 'draft' || assessment.status === 'live' || assessment.status === 'scheduled' || (assessment.status === 'closed' && !assessment.results_released)).slice(0, 3)
  const counts = [
    { label: 'Question papers', value: papersCount, detail: 'in your workspace', icon: FileText, tone: 'blue' },
    { label: 'Textbooks', value: textbooks.length, detail: 'in your library', icon: BookOpen, tone: 'green' },
    { label: 'Students', value: studentsCount, detail: 'across your classes', icon: GraduationCap, tone: 'amber' },
    { label: 'Assessments', value: assessmentsCount, detail: 'created so far', icon: FileCheck2, tone: 'violet' },
  ]

  return <><EducatorShell email={email} active={active} community={community}>
      <div className="page-content">
        <div className="welcome-row"><div><div className="eyebrow">{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: workspaceTimeZone }).toUpperCase()}</div><h1 className="font-serif text-balance">{active === 'Overview' ? 'Educator workspace' : active}</h1><p className="welcome-subtitle">{active === 'Overview' ? 'Manage your papers, class materials and assessments.' : sectionDescription(active)}</p></div>{active === 'Overview' && <button className="primary-button create-button" onClick={() => setModalOpen(true)}><Plus size={17} /> Create a paper</button>}</div>
        {active === 'AI settings' && <>{communityMemberKey && <CommunityReviewSettings key={communityMemberKey} memberKey={communityMemberKey} />}<GeminiKeySettings /></>}
        {active === 'Overview' ? <>
          <div className="stat-grid">{counts.map(item => <article className="stat-card" key={item.label}><div className={`stat-icon ${item.tone}`}><item.icon size={18} strokeWidth={1.8} /></div><p>{item.label}</p><div className="stat-bottom"><strong>{item.value}</strong><span>{item.detail}</span></div></article>)}</div>
          <section className="paper-section"><div className="section-heading"><div><h2>Recent papers</h2><p>Your latest drafts and assessments</p></div><Link className="text-button" href={sectionHref('Question papers')}>View all papers <ArrowIcon /></Link></div>
            {papers.length ? <div className="paper-table-wrap"><table className="paper-table"><thead><tr><th>Paper</th><th>Class</th><th>Questions</th><th>Status</th><th>Created</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{papers.slice(0, 5).map(paper => <tr key={paper.id}><td><div className="paper-name"><span className="paper-file-icon"><FileText size={16} /></span><div><strong>{paper.title}</strong><small>{paper.subject} · {paper.question_count ? `${paper.total_marks} marks` : 'marks set by question blueprint'}</small></div></div></td><td>Class {paper.class_level}</td><td>{paper.question_count}</td><td><span className={`status-pill status-${paper.status}`}>{paper.status}</span></td><td>{new Date(paper.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: workspaceTimeZone })}</td><td><Link className="text-button table-open-link" href={`/papers/${paper.id}`}>Open <ArrowIcon /></Link></td></tr>)}</tbody></table></div> : <div className="empty-papers"><div className="empty-icon"><FilePlus2 size={19} /></div><div><strong>Your first paper starts here</strong><p>Create a draft, then add chapters and a question blueprint.</p></div><button className="secondary-button" onClick={() => setModalOpen(true)}>Create a draft <ArrowIcon /></button></div>}
          </section>
          <section className="paper-section assessment-attention" aria-labelledby="attention-heading">
            <div className="section-heading"><div><h2 id="attention-heading">Assessments needing attention</h2><p>Pick up the next step for a class.</p></div><Link className="text-button" href={sectionHref('Online assessments')}>All assessments <ArrowIcon /></Link></div>
            {assessmentsNeedingAttention.length ? <div className="overview-assessment-list">{assessmentsNeedingAttention.map(assessment => {
              const closed = assessment.status === 'closed'
              const detail = closed
                ? assessment.attempts_count ? 'Review submissions and release results when grading is complete.' : 'Waiting for student submissions before results can be released.'
                : assessment.status === 'draft'
                  ? 'Finish setup, confirm recipients, then publish when ready.'
                  : assessment.status === 'scheduled'
                    ? `Scheduled to open ${assessment.starts_at ? new Date(assessment.starts_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: workspaceTimeZone }) : 'soon'}.`
                    : 'Monitor student progress and submissions.'
              return <article className="overview-assessment-row" key={assessment.id}><div className="overview-assessment-copy"><strong>{assessment.title}</strong><span>{assessment.paper_title} · {assessment.assignment_count} assigned · {assessment.attempts_count} attempts</span><p>{detail}</p></div><span className={`status-pill status-${assessment.status}`}>{assessment.status}</span><Link className="text-button" href={closed ? `/assessments/${assessment.id}/results` : assessment.status === 'draft' ? assessmentSectionHref(assessment.id) : `/assessments/${assessment.id}/results`}>{closed ? 'Review results' : assessment.status === 'draft' ? 'Finish setup' : 'Monitor attempts'} <ArrowIcon /></Link></article>
            })}</div> : <div className="overview-assessment-empty"><strong>No assessment follow-ups right now.</strong><span>New activity will appear here when an assessment needs your attention.</span></div>}
          </section>
          <section className="feature-banner"><div className="feature-copy"><p className="studio-kicker">TEXTBOOK LIBRARY</p><h2 className="font-serif text-balance">Start with the source.</h2><p>Upload a chapter, then build a paper around what your class is learning.</p><Link className="feature-button" href={sectionHref('Textbook library')}>Explore your library <ArrowIcon /></Link></div><StudyDeskArt className="educator-desk-art" /></section>
          <div className="trust-strip"><ShieldCheck size={15} /><span>Questions are always reviewed by an educator before they can be shared with students.</span><span className="trust-divider" /> <span>AI generation is off until your model is configured.</span></div>
        </> : <SectionContent active={active} papers={papers} paperLibrary={paperLibrary} paperLibraryCount={paperLibraryCount} paperLibraryError={paperLibraryError} paperPage={paperPage} paperPageCount={paperPageCount} paperQuery={paperQuery} paperClass={paperClass} paperStatus={paperStatus} approvedPapers={approvedPapers} textbooks={textbooks} students={students} studentsCount={studentsCount} assessmentsCount={assessmentsCount} assessments={assessments} sharedResources={sharedResources} onCreate={() => setModalOpen(true)} />}
      </div>
    </EducatorShell>
    {modalOpen && <div className="modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setModalOpen(false) }}><section className="create-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div className="modal-header"><div><span className="eyebrow">NEW PAPER DRAFT</span><h2 id="modal-title">Create a paper draft</h2><p>Set the basics. You can refine the blueprint next.</p></div><button className="icon-button" aria-label="Close dialog" onClick={() => setModalOpen(false)}><X size={19} /></button></div><CreatePaperForm onClose={() => setModalOpen(false)} /></section></div>}
  </>
}

function sectionDescription(active: string) {
  const descriptions: Record<string, string> = {
    'Textbook library': 'Keep your curriculum materials organized and ready to use.',
    'Question papers': 'Review drafts and manage your school’s assessment papers.',
    'Online assessments': 'Share approved papers with your classes when they are ready.',
    Students: 'Manage student access for your school workspace.',
    'Shared resources': 'Share PDFs and images with the students you choose.',
    'Storybook moderation': 'Review reported publications for your student roster.',
    'Syllabus manager': 'Create, edit, reorder and archive the syllabi that ground Daily Sprints.',
    'Missed-exam alerts': 'Find students who have not submitted a required exam and send in-app alerts.',
    'Daily sprint': 'Review or regenerate today’s AI-only 10-MCQ set for each class.',
    'Exam integrity': 'Review focus and copy-protection events recorded during assessments and Daily Sprints.',
    'QA fixtures': 'Seed notification and exam states for testing in development and QA.',
    'AI settings': 'Configure and verify your document and question-generation models.',
  }
  return descriptions[active] ?? 'Manage your school workspace.'
}

type CredentialState = { error?: string; success?: boolean; studentId?: string; password?: string }

function CredentialNotice({ state }: { state: CredentialState }) {
  if (state.error) return <p className="form-error" role="alert">{state.error}</p>
  if (!state.success) return null
  if (!state.password || !state.studentId) return <p className="student-edit-success" role="status">Student added. The password you entered is stored only as a salted hash.</p>
  return <div className="credential-notice" role="status"><div><strong>Save these sign-in details now</strong><span>The password is shown once and cannot be recovered later.</span></div><code>{state.studentId} · {state.password}</code></div>
}

function PasswordResetForm({ student }: { student: Student }) {
  const [state, action, pending] = useActionState<CredentialState, FormData>(resetStudentPassword, {})
  return <div className="student-action-cell"><form action={action}><input type="hidden" name="id" value={student.id} /><button className="text-button" type="submit" disabled={pending}>{pending ? 'Resetting…' : 'Reset password'}</button></form><CredentialNotice state={state} /></div>
}

function StudentManagementActions({ student }: { student: Student }) {
  const [editing, setEditing] = useState(false)
  const [updateState, updateAction, updatePending] = useActionState<{ error?: string; success?: boolean }, FormData>(updateStudent, {})
  const [deleteState, deleteAction, deletePending] = useActionState<{ error?: string; success?: boolean }, FormData>(deleteStudent, {})

  return <div className="student-management-actions">
    <button className="text-button" type="button" aria-expanded={editing} onClick={() => setEditing(value => !value)}>{editing ? 'Close editor' : 'Edit details'}</button>
    {editing && <form action={updateAction} className="student-edit-form">
      <input type="hidden" name="id" value={student.id} />
      <label className="form-field">Student ID<input name="student_id" defaultValue={student.student_id} required minLength={2} maxLength={40} pattern="[A-Za-z0-9_-]{2,40}" /></label>
      <label className="form-field">Student name<input name="full_name" defaultValue={student.full_name} required minLength={2} maxLength={120} /></label>
      <label className="form-field">Class<select name="class_level" defaultValue={String(student.class_level)}>{Array.from({ length: 12 }, (_, index) => <option key={index + 1} value={index + 1}>Class {index + 1}</option>)}</select></label>
      <label className="form-field">Section<input name="section" defaultValue={student.section} required maxLength={10} /></label>
      <label className="form-field">Email<input name="email" type="email" defaultValue={student.email ?? ''} maxLength={254} /></label>
      <label className="form-field">New password <span className="student-edit-hint">Optional</span><input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={128} /></label>
      <label className="form-field">Confirm password<input name="password_confirmation" type="password" autoComplete="new-password" minLength={12} maxLength={128} /></label>
      <p className="student-edit-hint student-edit-password-hint">Leave both password fields blank to keep the current password. Passwords are stored as salted hashes.</p>
      {updateState.error && <p className="form-error" role="alert">{updateState.error}</p>}
      {updateState.success && <p className="student-edit-success" role="status">Student details saved.</p>}
      <button className="primary-button student-add-button" type="submit" disabled={updatePending}>{updatePending ? 'Saving…' : 'Save changes'}</button>
    </form>}
    <form action={deleteAction} onSubmit={event => { if (!window.confirm(`Permanently delete ${student.full_name}? Students with assessment history will be deactivated instead to preserve results.`)) event.preventDefault() }}>
      <input type="hidden" name="id" value={student.id} />
      <button className="text-button student-delete-button" type="submit" disabled={deletePending}>{deletePending ? 'Removing…' : 'Delete student'}</button>
      {deleteState.error && <p className="form-error" role="alert">{deleteState.error}</p>}
      {deleteState.success && <p className="student-edit-success" role="status">Student deleted.</p>}
    </form>
  </div>
}

function StudentRoster({ students, studentsCount }: { students: Student[]; studentsCount: number }) {
  const [state, action, pending] = useActionState<CredentialState, FormData>(createStudent, {})
  return <div className="student-roster-stack"><section className="module-card"><div className="section-heading"><div><h2>Student roster</h2><p>{studentsCount} student {studentsCount === 1 ? 'account' : 'accounts'} · scoped to your school</p></div><span className="coming-soon-pill">PASSWORDS STORED AS HASHES</span></div>
    <form action={action} className="student-create-form"><label className="form-field"><span>Student name</span><input name="full_name" required minLength={2} maxLength={120} placeholder="Full name" /></label><label className="form-field"><span>Student ID</span><input name="student_id" required pattern="[A-Za-z0-9_-]{2,40}" placeholder="e.g. STU-1042" /></label><label className="form-field"><span>Class</span><select name="class_level" defaultValue="8">{Array.from({ length: 12 }, (_, index) => <option key={index + 1} value={index + 1}>Class {index + 1}</option>)}</select></label><label className="form-field"><span>Section</span><input name="section" defaultValue="A" required maxLength={10} /></label><label className="form-field"><span>Email <small>Optional</small></span><input name="email" type="email" maxLength={254} placeholder="student@example.com" /></label><label className="form-field"><span>Set student password</span><input name="password" type="password" required minLength={12} maxLength={128} autoComplete="new-password" placeholder="At least 12 characters" /></label><button className="primary-button student-add-button" type="submit" disabled={pending}><Plus size={15} />{pending ? 'Adding…' : 'Add student'}</button>
      <CredentialNotice state={state} />
    </form>
    {students.length ? <div className="paper-table-wrap"><table className="paper-table student-table"><thead><tr><th>Student</th><th>Student ID</th><th>Class</th><th>Status</th><th>Credentials</th><th>Access</th><th>Manage</th></tr></thead><tbody>{students.map(student => <tr key={student.id}><td><div className="paper-name"><span className="paper-file-icon"><GraduationCap size={16} /></span><div><strong>{student.full_name}</strong><small>{student.email || 'No email provided'}</small></div></div></td><td>{student.student_id}</td><td>Class {student.class_level} · {student.section}</td><td><span className={`status-pill ${student.is_active ? 'status-approved' : 'status-draft'}`}>{student.is_active ? 'Active' : 'Inactive'}</span></td><td><PasswordResetForm student={student} /></td><td><form action={setStudentActive}><input type="hidden" name="id" value={student.id} /><input type="hidden" name="is_active" value={String(!student.is_active)} /><button className="secondary-button student-toggle" type="submit">{student.is_active ? 'Deactivate' : 'Activate'}</button></form></td><td><StudentManagementActions student={student} /></td></tr>)}</tbody></table></div> : <div className="module-empty roster-empty"><span className="empty-icon"><Users size={20} /></span><h3>Your roster starts with the first student</h3><p>Add a student above. A strong random password is generated and shown only once.</p></div>}
    <p className="roster-security-note"><ShieldCheck size={15} /> Student passwords are salted and hashed before storage. Never share credentials over public channels.</p>
  </section><StorybookRosterCredits students={students} /></div>
}

function SectionContent({ active, papers, paperLibrary, paperLibraryCount, paperLibraryError, paperPage, paperPageCount, paperQuery, paperClass, paperStatus, approvedPapers, textbooks, students, studentsCount, assessmentsCount, assessments, sharedResources, onCreate }: { active: string; papers: Paper[]; paperLibrary: Paper[]; paperLibraryCount: number; paperLibraryError: boolean; paperPage: number; paperPageCount: number; paperQuery: string; paperClass: string; paperStatus: string; approvedPapers: { id: string; title: string; class_level: number; status: string }[]; textbooks: Textbook[]; students: Student[]; studentsCount: number; assessmentsCount: number; assessments: Assessment[]; sharedResources: SharedResource[]; onCreate: () => void }) {
  if (active === 'Question papers') return <section className="module-card paper-library-card">
    <div className="section-heading"><div><h2>All question papers</h2><p>{paperLibraryCount} {paperLibraryCount === 1 ? 'paper' : 'papers'} in your workspace</p></div><button className="primary-button" onClick={onCreate}><Plus size={16} /> New paper</button></div>
    <form className="paper-library-filters" method="get" action="/">
      <input type="hidden" name="section" value="Question papers" />
      <label><span>Search by title</span><input type="search" name="paperQuery" maxLength={80} defaultValue={paperQuery} placeholder="e.g. Unit Test 2" /></label>
      <label><span>Class</span><select name="paperClass" defaultValue={paperClass}><option value="">All classes</option>{Array.from({ length: 12 }, (_, index) => <option key={index + 1} value={index + 1}>Class {index + 1}</option>)}</select></label>
      <label><span>Status</span><select name="paperStatus" defaultValue={paperStatus}><option value="">All statuses</option>{['draft', 'review', 'approved', 'published', 'archived'].map(status => <option key={status} value={status}>{status[0].toUpperCase() + status.slice(1)}</option>)}</select></label>
      <button className="secondary-button" type="submit"><Search size={15} /> Apply filters</button>
      {(paperQuery || paperClass || paperStatus) && <Link className="text-button paper-clear-filters" href={sectionHref('Question papers')}>Clear filters</Link>}
    </form>
    {paperLibraryError ? <div className="paper-library-error" role="alert"><strong>Could not load your papers.</strong><span>Refresh the page or try again.</span><Link className="text-button" href={paperPageHref(paperPage, { paperQuery, paperClass, paperStatus })}>Try again <ArrowIcon /></Link></div> : paperLibrary.length ? <div className="paper-table-wrap"><table className="paper-table"><thead><tr><th>Paper</th><th>Class</th><th>Marks</th><th>Status</th><th>Created</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{paperLibrary.map(paper => <tr key={paper.id}><td><div className="paper-name"><span className="paper-file-icon"><FileText size={16} /></span><div><strong>{paper.title}</strong><small>{paper.subject}</small></div></div></td><td>Class {paper.class_level}</td><td>{paper.question_count ? paper.total_marks : '—'}</td><td><span className={`status-pill status-${paper.status}`}>{paper.status}</span></td><td>{new Date(paper.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</td><td><div className="row-actions"><Link className="text-button table-open-link" href={`/papers/${paper.id}`}>Review <ArrowIcon /></Link><RecordDeleteButton kind="paper" id={paper.id} label={paper.title} /></div></td></tr>)}</tbody></table></div> : <div className="module-empty"><span className="empty-icon"><FileText size={20} /></span><h3>{paperQuery || paperClass || paperStatus ? 'No papers match these filters' : 'No papers yet'}</h3><p>{paperQuery || paperClass || paperStatus ? 'Try a different title, class, or status.' : 'Save a draft first. It will appear here for you to continue working on.'}</p>{paperQuery || paperClass || paperStatus ? <Link className="text-button" href={sectionHref('Question papers')}>Clear filters <ArrowIcon /></Link> : <button className="secondary-button" onClick={onCreate}>Create a draft <ArrowIcon /></button>}</div>}
    {!paperLibraryError && paperLibraryCount > 0 && <nav className="paper-pagination" aria-label="Paper library pages">
      {paperPage > 1 ? <Link className="paper-page-link" href={paperPageHref(paperPage - 1, { paperQuery, paperClass, paperStatus })}>Previous</Link> : <span className="paper-page-link" aria-disabled="true">Previous</span>}
      <span aria-current="page">Page {paperPage} of {paperPageCount}</span>
      {paperPage < paperPageCount ? <Link className="paper-page-link" href={paperPageHref(paperPage + 1, { paperQuery, paperClass, paperStatus })}>Next</Link> : <span className="paper-page-link" aria-disabled="true">Next</span>}
    </nav>}
  </section>
  if (active === 'Textbook library') return <div className="library-stack"><section className="module-card"><div className="section-heading"><div><h2>Your source materials</h2><p>{textbooks.length} {textbooks.length === 1 ? 'textbook' : 'textbooks'} saved</p></div><span className="coming-soon-pill">AI TEXT EXTRACTION</span></div>{textbooks.length ? <div className="paper-table-wrap"><table className="paper-table"><thead><tr><th>Document</th><th>Class</th><th>Status</th><th>Added</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{textbooks.map(book => <tr key={book.id}><td><div className="paper-name"><span className="paper-file-icon"><BookOpen size={16} /></span><div><strong>{book.title}</strong><small>{book.subject}</small></div></div></td><td>Class {book.class_level}</td><td><span className={`status-pill ${book.status === 'ready' ? 'status-approved' : book.status === 'failed' ? 'status-review' : 'status-draft'}`}>{book.status === 'ready' ? `Ready · ${book.page_count} pages` : book.status}</span></td><td>{new Date(book.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</td><td><div className="row-actions"><ParseTextbookButton textbookId={book.id} status={book.status} /><RecordDeleteButton kind="textbook" id={book.id} label={book.title} /></div></td></tr>)}</tbody></table></div> : <EmptyState icon={<Library size={20} />} title="Build your source library" copy="Upload a textbook PDF or page image. Text is extracted privately and becomes available as a source for paper generation." />}</section><TextbookUpload /></div>
  if (active === 'Students') return <StudentRoster students={students} studentsCount={studentsCount} />
    if (active === 'Storybook moderation') return <StorybookModeration />
  if (active === 'Online assessments') return <AssessmentManagement assessments={assessments} papers={approvedPapers} students={students} />
  if (active === 'Shared resources') return <SharedResourcesManager students={students} resources={sharedResources} />
  if (active === 'Syllabus manager') return <SyllabusManager />
  if (active === 'Missed-exam alerts') return <MissedExamAlerts />
  if (active === 'Daily sprint') return <DailySprintPanel />
  if (active === 'Exam integrity') return <IntegrityAudit />
  if (active === 'QA fixtures') return <QaFixturesPanel />
  if (active === 'AI settings') return <section className="module-card settings-card"><div className="settings-icon"><BrainCircuit size={20} /></div><div className="settings-content"><h2>AI model connection</h2><p>Verify your NVIDIA API credential and confirm that each selected model is available to your account before starting any generation work.</p><div className="settings-status"><span className="status-indicator" /> Model connection has not been tested</div><div className="settings-callout"><ShieldCheck size={16} /><span>AI results remain drafts with educator review required. The API credential is used only by server-side routes.</span></div><AiConnectionCheck /></div></section>
  return <section className="module-card"><div className="section-heading"><div><h2>{active}</h2><p>{sectionDescription(active)}</p></div></div><EmptyState icon={<CircleHelp size={20} />} title="This workspace section is being set up" copy="No sample records are displayed. Your connected database is the source of truth." /></section>
}

function EmptyState({ icon, title, copy, action }: { icon: React.ReactNode; title: string; copy: string; action?: () => void }) {
  return <div className="module-empty"><span className="empty-icon">{icon}</span><h3>{title}</h3><p>{copy}</p>{action && <button className="secondary-button" onClick={action}>Create a draft <ArrowIcon /></button>}</div>
}
