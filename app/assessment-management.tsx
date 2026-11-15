'use client'

import { useActionState } from 'react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Check, Clipboard, FileCheck2, KeyRound, Plus, Users } from 'lucide-react'
import { assignStudents, closeAssessment, createAssessment, createAssessmentAccessCode, publishAssessment, releaseAssessmentResults } from './assessment-actions'

type Paper = { id: string; title: string; class_level: number; status: string }
type Student = { id: string; full_name: string; student_id: string; class_level: number; section: string; is_active: boolean }
type Assessment = { id: string; title: string; paper_id: string; status: string; starts_at: string | null; ends_at: string | null; access_code_expires_at: string | null; results_released: boolean; assignment_count: number; attempts_count: number; paper_class_level: number | null }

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

function AccessCodeForm({ assessmentId }: { assessmentId: string }) {
  const [state, action, pending] = useActionState<{ error?: string; code?: string; assessmentId?: string }, FormData>(createAssessmentAccessCode, {})
  const [copied, setCopied] = useState(false)
  async function copyCode() {
    if (!state.code) return
    await navigator.clipboard.writeText(state.code)
    setCopied(true)
  }
  return <form action={action} className="assessment-code-form">
    <input type="hidden" name="assessment_id" value={assessmentId} />
    <label className="form-field"><span>Code expiry <small>Optional</small></span><input name="expires_at" type="datetime-local" /></label>
    <button className="secondary-button" type="submit" disabled={pending}><KeyRound size={14} />{pending ? 'Generating…' : 'Generate / rotate code'}</button>
    {state.error && <p className="form-error" role="alert">{state.error}</p>}
    {state.code && <div className="assessment-code-reveal" role="status"><div><strong>Copy this code now</strong><span>It is shown once. Rotating it invalidates the previous code.</span></div><code>{state.code}</code><button className="icon-button" type="button" onClick={copyCode} aria-label="Copy access code"><Clipboard size={15} /></button>{copied && <span className="sr-only">Copied</span>}</div>}
  </form>
}

function AssignmentForm({ assessment, students }: { assessment: Assessment; students: Student[] }) {
  const eligible = students.filter(student => student.is_active && (assessment.paper_class_level == null || student.class_level === assessment.paper_class_level))
  return <form action={assignStudents} className="assessment-assignment-form">
    <input type="hidden" name="assessment_id" value={assessment.id} />
    <fieldset><legend><Users size={14} /> Assign students <span>{assessment.assignment_count} assigned</span></legend>
      {eligible.length ? <div className="assessment-student-options">{eligible.map(student => <label key={student.id}><input type="checkbox" name="student_id" value={student.id} /><span>{student.full_name}<small>{student.student_id} · Class {student.class_level} {student.section}</small></span></label>)}</div> : <p className="assessment-subtle">No active students are available for this paper&apos;s class.</p>}
    </fieldset>
    {eligible.length > 0 && <button className="text-button" type="submit">Assign selected students <span aria-hidden="true">→</span></button>}
  </form>
}

export function AssessmentManagement({ assessments, papers, students }: { assessments: Assessment[]; papers: Paper[]; students: Student[] }) {
  const router = useRouter()
  return <div className="assessment-management">
    <section className="module-card"><div className="section-heading"><div><h2>Create an online assessment</h2><p>Only educator-approved papers can be scheduled, assigned and shared.</p></div></div><CreateAssessmentForm papers={papers.filter(paper => paper.status === 'approved')} /></section>
    {assessments.length ? assessments.map(assessment => <article className="module-card assessment-card" key={assessment.id}>
      <div className="assessment-card-heading"><div><span className="eyebrow">ONLINE ASSESSMENT</span><h2>{assessment.title}</h2><p>{assessment.assignment_count} assigned · {assessment.attempts_count} attempts</p></div><span className={`status-pill status-${assessment.status}`}>{assessment.status}</span></div>
      <AccessCodeForm assessmentId={assessment.id} />
      <AssignmentForm assessment={assessment} students={students} />
      <div className="assessment-card-actions">
        {assessment.status === 'draft' && <form action={async formData => { await publishAssessment(formData); router.refresh() }}><input type="hidden" name="assessment_id" value={assessment.id} /><button className="primary-button" type="submit">Publish to assigned students</button></form>}
        {(assessment.status === 'live' || assessment.status === 'scheduled') && <form action={async formData => { await closeAssessment(formData); router.refresh() }}><input type="hidden" name="assessment_id" value={assessment.id} /><button className="secondary-button" type="submit">{assessment.status === 'scheduled' ? 'Cancel scheduled assessment' : 'Close assessment'}</button></form>}
        <a className="text-button" href={`/assessments/${assessment.id}/results`}>Review attempts <span aria-hidden="true">→</span></a>
        {assessment.status === 'closed' && !assessment.results_released && <form action={async formData => { await releaseAssessmentResults(formData); router.refresh() }}><input type="hidden" name="assessment_id" value={assessment.id} /><button className="secondary-button" type="submit">Release results</button></form>}
        {assessment.results_released && <span className="assessment-success"><Check size={14} /> Results released</span>}
      </div>
    </article>) : <section className="module-empty"><span className="empty-icon"><FileCheck2 size={20} /></span><h3>No online assessments yet</h3><p>Create a draft from an approved paper, assign the class, generate a code, then publish. Access codes are stored as hashes and shown only once.</p></section>}
    <p className="roster-security-note"><KeyRound size={14} /> Codes expire when configured and can be rotated at any time. Students only receive questions attached to their own assignments.</p>
  </div>
}
