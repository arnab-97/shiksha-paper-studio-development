'use client'

import { FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, Check, Clock3, FileCheck2, KeyRound } from 'lucide-react'

type Assessment = { id: string; title: string; status: string; starts_at: string | null; ends_at: string | null; results_released: boolean; paper: { subject: string; class_level: number; duration_minutes: number; total_marks: number } | null; attempt: { status: string; score: number | null } | null }

export function StudentAssessmentList({ assessments }: { assessments: Assessment[] }) {
  const router = useRouter()
  const [codes, setCodes] = useState<Record<string, string>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [pending, setPending] = useState<string | null>(null)

  async function start(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault()
    setPending(id)
    setErrors(previous => ({ ...previous, [id]: '' }))
    const code = new FormData(event.currentTarget).get('access_code')
    const response = await fetch(`/api/student/assessments/${id}/start`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accessCode: code }) })
    const result = await response.json().catch(() => ({}))
    setPending(null)
    if (!response.ok) { setErrors(previous => ({ ...previous, [id]: result.error ?? 'Assessment could not be opened.' })); return }
    router.push(`/student/assessments/${id}`)
  }

  if (!assessments.length) return <div className="student-empty"><FileCheck2 size={21} /><h2>No assessments available</h2><p>Your school has not assigned an active assessment to you yet.</p></div>
  return <div className="student-assessment-grid">{assessments.map(assessment => <article className="student-assessment-card" key={assessment.id}><span className="student-assessment-icon"><FileCheck2 size={18} /></span><span className={`status-pill status-${assessment.attempt?.status ?? assessment.status}`}>{assessment.attempt?.status ?? assessment.status}</span><h2>{assessment.title}</h2><p>{assessment.paper?.subject} · Class {assessment.paper?.class_level}</p><div className="student-assessment-meta"><span><Clock3 size={14} /> {assessment.paper?.duration_minutes} min</span><span>{assessment.paper?.total_marks} marks</span></div>{assessment.attempt?.status === 'in_progress' ? <a className="primary-button" href={`/student/assessments/${assessment.id}`}>Continue assessment <ArrowRight size={15} /></a> : assessment.attempt ? <p className="assessment-success"><Check size={14} /> Submitted · Results {assessment.results_released ? <a href="/student/results">are available</a> : 'will be released by your educator'}</p> : <form onSubmit={event => start(event, assessment.id)} className="student-code-form"><label className="form-field"><span>Access code</span><input name="access_code" required maxLength={32} autoComplete="off" value={codes[assessment.id] ?? ''} onChange={event => setCodes(previous => ({ ...previous, [assessment.id]: event.target.value }))} /></label>{errors[assessment.id] && <p className="form-error" role="alert">{errors[assessment.id]}</p>}<button className="primary-button" type="submit" disabled={pending === assessment.id}><KeyRound size={14} />{pending === assessment.id ? 'Opening…' : 'Start assessment'} <ArrowRight size={14} /></button></form>}</article>)}</div>
}
