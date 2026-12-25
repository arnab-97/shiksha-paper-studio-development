'use client'

import { useActionState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useEffect, useState, useTransition } from 'react'
import { Check, Clipboard, FileCheck2, FileUp, KeyRound, Plus, Printer, Users } from 'lucide-react'
import { assignStudents, closeAssessment, createAssessment, createAssessmentAccessCode, publishAssessment, releaseAssessmentResults } from './assessment-actions'
import { AssessmentSourcePdfUpload } from './assessment-source-pdf-upload'

type Paper = { id: string; title: string; class_level: number; status: string }
type Student = { id: string; full_name: string; student_id: string; class_level: number; section: string; is_active: boolean }
type Assessment = { id: string; title: string; paper_id: string; paper_title: string; status: string; starts_at: string | null; ends_at: string | null; access_code_expires_at: string | null; has_access_code: boolean; results_released: boolean; question_pdf_path: string | null; assignment_count: number; assigned_student_ids: string[]; attempts_count: number; paper_class_level: number | null }

function ReleaseResultsForm({ assessmentId, attemptsCount, alreadyReleased }: { assessmentId: string; attemptsCount: number; alreadyReleased: boolean }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [message, setMessage] = useState('')
  const successMessage = alreadyReleased ? 'Study rewards checked.' : 'Results released to students.'
  return <details className="assessment-release-review">
    <summary>{alreadyReleased ? 'Check study reward delivery' : 'Review before releasing results'}</summary>
    <p>{alreadyReleased ? 'Results are already available. Use this check to safely retry any missing strong-score rewards.' : 'Once released, students assigned to this assessment can view their scores and any teacher feedback that has been approved.'}</p>
    {attemptsCount === 0 && <p className="assessment-subtle">There are no student submissions to release yet.</p>}
    <form action={formData => startTransition(async () => {
      setMessage('')
      const result = await releaseAssessmentResults(formData)
      setMessage(result.error ?? (result.success ? successMessage : 'Results could not be released.'))
      if (result.success) router.refresh()
    })}>
      <input type="hidden" name="assessment_id" value={assessmentId} />
      <button className="secondary-button" type="submit" disabled={pending || attemptsCount === 0}>{pending ? 'Checking…' : alreadyReleased ? 'Check study rewards' : 'Confirm release'}</button>
      {message && <p className={message === successMessage ? 'assessment-success' : 'form-error'} role={message === successMessage ? 'status' : 'alert'}>{message}</p>}
    </form>
  </details>
}

const assessmentDate = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })

function PublishAssessmentReview({ assessment, students }: { assessment: Assessment; students: Student[] }) {
  const [state, action, pending] = useActionState(async (_previous: { error?: string; success?: string }, formData: FormData) => publishAssessment(formData), {})
  if (assessment.status !== 'draft' && !state.success) return null
  const assigned = new Set(assessment.assigned_student_ids)
  const recipients = students.filter(student => assigned.has(student.id)).map(student => student.full_name)
  const recipientSummary = recipients.length > 6 ? `${recipients.slice(0, 6).join(', ')} and ${recipients.length - 6} more` : recipients.join(', ')
  const canPublish = assessment.status === 'draft' && assessment.assignment_count > 0 && assessment.has_access_code && !state.success
  const startTime = assessment.starts_at ? assessmentDate.format(new Date(assessment.starts_at)) : 'When the assessment is published'
  const endTime = assessment.ends_at ? assessmentDate.format(new Date(assessment.ends_at)) : 'No closing time set'
  const codeExpiry = assessment.access_code_expires_at ? assessmentDate.format(new Date(assessment.access_code_expires_at)) : 'No expiry set'

  return <details className="assessment-publish-review">
    <summary>Review assignment before publishing</summary>
    <dl className="assessment-publish-details">
      <div><dt>Paper</dt><dd>{assessment.paper_title} · Class {assessment.paper_class_level ?? '—'}</dd></div>
      <div><dt>Recipients</dt><dd>{assessment.assignment_count} assigned{recipientSummary ? ` · ${recipientSummary}` : ''}</dd></div>
      <div><dt>Opens</dt><dd>{startTime}</dd></div>
      <div><dt>Closes</dt><dd>{endTime}</dd></div>
      <div><dt>Access code expires</dt><dd>{assessment.has_access_code ? codeExpiry : 'No code generated yet'}</dd></div>
    </dl>
    {assessment.assignment_count === 0 && <p className="form-error" role="alert">Assign at least one student before publishing this assessment.</p>}
    {!assessment.has_access_code && <p className="form-error" role="alert">Generate an access code before publishing this assessment.</p>}
    {state.error && <p className="form-error" role="alert">{state.error}</p>}
    {state.success && <p className="assessment-success" role="status">{state.success} <Link href={`/assessments/${assessment.id}/results`}>Monitor this assessment</Link></p>}
    <form action={action}>
      <input type="hidden" name="assessment_id" value={assessment.id} />
      <button className="primary-button" type="submit" disabled={!canPublish || pending}>{pending ? 'Publishing…' : state.success ? 'Published' : 'Confirm and publish'}</button>
    </form>
  </details>
}

function CreateAssessmentForm({ papers }: { papers: Paper[] }) {
  const [state, action, pending] = useActionState<{ error?: string; success?: boolean }, FormData>(createAssessment, {})
  if (!papers.length) return <div className="assessment-notice"><FileCheck2 size={17} /><span>Review and approve every question in a paper before it can be published here.</span></div>
  return <form action={action} className="assessment-create-form">
    <label className="form-field"><span>Approved paper</span><select name="paper_id" required defaultValue=""><option value="" disabled>Select a paper</option>{papers.map(paper => <option value={paper.id} key={paper.id}>{paper.title} · Class {paper.class_level}</option>)}</select></label>
    <label className="form-field"><span>Assessment title</span><input name="title" required minLength={2} maxLength={160} placeholder="e.g. Mathematics Unit Test" /></label>
    <label className="form-field"><span>Starts at <small>Optional</small></span><input name="starts_at" type="datetime-local" /></label>
    <label className="form-field"><span>Ends at <small>Optional</small></span><input name="ends_at" type="datetime-local" /></label>
    <button className="primary-button" type="submit" disabled={pending}><Plus size={15} />{pending ? 'Creating…' : 'Create draft'}</button>
    {state.error && <p className="form-error" role="alert">{state.error}</p>}
    {state.success && <p className="assessment-success" role="status"><Check size={15} /> Draft created. Set a code and assign the class below.</p>}
  </form>
}

function AccessCodeForm({ assessmentId, title }: { assessmentId: string; title: string }) {
  const [state, action, pending] = useActionState<{ error?: string; code?: string; assessmentId?: string }, FormData>(createAssessmentAccessCode, {})
  const [copied, setCopied] = useState(false)
  async function copyCode() {
    if (!state.code) return
    const shareMessage = `Hello! Your online assessment is ready.\n\nAssessment: ${title}\nAccess code: ${state.code}\n\nOpen your student dashboard: ${typeof window !== 'undefined' ? window.location.origin : ''}/student/assessments\nSign in, select this assessment, and enter the access code to begin. Please complete it during the assigned time window.`
    await navigator.clipboard.writeText(shareMessage)
    setCopied(true)
  }
  return <form action={action} className="assessment-code-form">
    <input type="hidden" name="assessment_id" value={assessmentId} />
    <label className="form-field"><span>Code expiry <small>Optional</small></span><input name="expires_at" type="datetime-local" /></label>
    <button className="secondary-button" type="submit" disabled={pending}><KeyRound size={14} />{pending ? 'Generating…' : 'Generate / rotate code'}</button>
    {state.error && <p className="form-error" role="alert">{state.error}</p>}
    {state.code && <div className="assessment-code-reveal" role="status"><div><strong>Copy this code now</strong><span>It is shown once. Rotating it invalidates the previous code.</span></div><code>{state.code}</code><button className="secondary-button share-assessment-button" type="button" onClick={copyCode}><Clipboard size={14} />{copied ? 'Message copied' : 'Copy student message'}</button><p className="assessment-share-preview">Hello! Your online assessment is ready: {title}. Sign in at your student dashboard, select this assessment, and enter access code <strong>{state.code}</strong>.</p></div>}
  </form>
}

function AssignmentForm({ assessment, students, readOnly = false }: { assessment: Assessment; students: Student[]; readOnly?: boolean }) {
  const [state, action, pending] = useActionState<{ error?: string; success?: string }, FormData>(assignStudents, {})
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const assigned = new Set(assessment.assigned_student_ids)
  const eligible = students.filter(student => (student.is_active || assigned.has(student.id)) && (assessment.paper_class_level == null || student.class_level === assessment.paper_class_level))
  const visible = eligible.filter(student => `${student.full_name} ${student.student_id} ${student.section}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))

  useEffect(() => setSelected(new Set()), [assessment.assigned_student_ids])

  return <form action={action} className="assessment-assignment-form">
    <input type="hidden" name="assessment_id" value={assessment.id} />
    <fieldset><legend><Users size={14} /> Assign students <span>{assessment.assignment_count} assigned</span></legend>
      {eligible.length ? <>
        <div className="assignment-tools"><label className="assignment-search"><span className="sr-only">Search students to assign</span><input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search by name, ID or section" /></label><div>{!readOnly && <><button className="text-button" type="button" onClick={() => setSelected(new Set([...selected, ...visible.filter(student => !assigned.has(student.id)).map(student => student.id)]))}>Select visible</button><button className="text-button" type="button" onClick={() => setSelected(new Set())}>Clear selection</button></>}</div></div>
        <div className="assessment-student-options">{visible.map(student => {
          const isAssigned = assigned.has(student.id)
          return <label className={isAssigned ? 'student-option-assigned' : ''} key={student.id}><input type="checkbox" name="student_id" value={student.id} checked={isAssigned || selected.has(student.id)} disabled={isAssigned || readOnly} onChange={event => setSelected(current => { const next = new Set(current); event.target.checked ? next.add(student.id) : next.delete(student.id); return next })} /><span>{student.full_name}<small>{student.student_id} · Class {student.class_level} {student.section}{isAssigned ? ' · Assigned' : ''}</small></span></label>
        })}{!visible.length && <p className="assessment-subtle">No students match this search.</p>}</div>
        <p className="assignment-selection-count" aria-live="polite">{selected.size} selected to add</p>
      </> : <p className="assessment-subtle">No active students are available for this paper&apos;s class.</p>}
    </fieldset>
    {state.error && <p className="form-error" role="alert">{state.error}</p>}{state.success && <p className="assessment-success" role="status"><Check size={14} />{state.success}</p>}
    {!readOnly && eligible.length > 0 && <button className="text-button" type="submit" disabled={pending || selected.size === 0}>{pending ? 'Assigning…' : 'Assign selected students'} <span aria-hidden="true">→</span></button>}
  </form>
}

export function AssessmentManagement({ assessments, papers, students }: { assessments: Assessment[]; papers: Paper[]; students: Student[] }) {
  const router = useRouter()
  return <div className="assessment-management">
    <section className="module-card"><div className="section-heading"><div><h2>Create an online assessment</h2><p>Only educator-approved papers can be scheduled, assigned and shared.</p></div></div><CreateAssessmentForm papers={papers.filter(paper => paper.status === 'approved')} /></section>
    {assessments.length ? assessments.map(assessment => <article id={`assessment-${assessment.id}`} className="module-card assessment-card" key={assessment.id}>
      <div className="assessment-card-heading"><div><span className="eyebrow">ONLINE ASSESSMENT</span><h2>{assessment.title}</h2><p>{assessment.assignment_count} assigned · {assessment.attempts_count} attempts</p></div><span className={`status-pill status-${assessment.status}`}>{assessment.status}</span></div>
      <AssessmentSourcePdfUpload assessmentId={assessment.id} hasPdf={Boolean(assessment.question_pdf_path)} allowUpload={assessment.status !== 'closed'} />
      {assessment.status !== 'closed' && <AccessCodeForm assessmentId={assessment.id} title={assessment.title} />}
      <AssignmentForm assessment={assessment} students={students} readOnly={assessment.status === 'closed'} />
      <div className="assessment-card-actions">
        <PublishAssessmentReview assessment={assessment} students={students} />
        {(assessment.status === 'live' || assessment.status === 'scheduled') && <form action={async formData => { await closeAssessment(formData); router.refresh() }}><input type="hidden" name="assessment_id" value={assessment.id} /><button className="secondary-button" type="submit">{assessment.status === 'scheduled' ? 'Cancel scheduled assessment' : 'Close assessment'}</button></form>}
        <a className="secondary-button" href={`/assessments/${assessment.id}/paper`}><Printer size={14} /> Print / Save exam PDF</a>
        <a className="text-button" href={`/assessments/${assessment.id}/results`}>Review attempts <span aria-hidden="true">→</span></a>
{assessment.status === 'closed' && <ReleaseResultsForm assessmentId={assessment.id} attemptsCount={assessment.attempts_count} alreadyReleased={assessment.results_released} />}
  {assessment.results_released && <span className="assessment-success"><Check size={14} /> Results released</span>}
      </div>
    </article>) : <section className="module-empty"><span className="empty-icon"><FileCheck2 size={20} /></span><h3>No online assessments yet</h3><p>Create a draft from an approved paper, assign the class, generate a code, then publish. Access codes are stored as hashes and shown only once.</p></section>}
    <p className="roster-security-note"><KeyRound size={14} /> Codes expire when configured and can be rotated at any time. Students only receive questions attached to their own assignments.</p>
  </div>
}
