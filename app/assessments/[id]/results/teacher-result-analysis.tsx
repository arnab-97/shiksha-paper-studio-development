'use client'

import { useState } from 'react'
import { Check, LoaderCircle, RefreshCw, Save, Sparkles } from 'lucide-react'
import type { ResultAnalysis } from '@/lib/result-analysis'

type Review = {
  id: string
  status: 'draft' | 'accepted'
  ai_analysis: ResultAnalysis
  teacher_analysis: ResultAnalysis | null
  teacher_note: string | null
}

export function TeacherResultAnalysis({ assessmentId, attemptId, initialReview, disabled }: { assessmentId: string; attemptId: string; initialReview: Review | null; disabled: boolean }) {
  const [review, setReview] = useState(initialReview)
  const [analysis, setAnalysis] = useState<ResultAnalysis | null>(initialReview?.teacher_analysis ?? initialReview?.ai_analysis ?? null)
  const [teacherNote, setTeacherNote] = useState(initialReview?.teacher_note ?? '')
  const [busy, setBusy] = useState<'generate' | 'save' | 'accept' | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function requestReport() {
    setBusy('generate')
    setError('')
    setMessage('')
    try {
      const response = await fetch(`/api/assessments/${assessmentId}/analysis`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ attemptId }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload.error ?? 'The report could not be generated.')
      setReview(payload.review)
      setAnalysis(payload.review.teacher_analysis ?? payload.review.ai_analysis)
      setTeacherNote(payload.review.teacher_note ?? '')
      setMessage('AI draft ready for teacher review. Check the evidence before sharing it.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The report could not be generated.')
    } finally {
      setBusy(null)
    }
  }

  async function saveReport(accept: boolean) {
    if (!analysis) return
    setBusy(accept ? 'accept' : 'save')
    setError('')
    setMessage('')
    try {
      const response = await fetch(`/api/assessments/${assessmentId}/analysis`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ attemptId, teacherAnalysis: analysis, teacherNote, accept }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload.error ?? 'The report could not be saved.')
      setReview(payload.review)
      setAnalysis(payload.review.teacher_analysis)
      setMessage(accept ? 'Teacher-approved. Students can view this after results are released.' : 'Draft saved. It is not visible to the student yet.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The report could not be saved.')
    } finally {
      setBusy(null)
    }
  }

  function updateStrength(index: number, key: 'title' | 'detail', value: string) {
    if (!analysis) return
    setAnalysis({ ...analysis, strengths: analysis.strengths.map((item, itemIndex) => itemIndex === index ? { ...item, [key]: value } : item) })
  }

  function updateImprovement(index: number, key: 'topic' | 'issue' | 'nextStep', value: string) {
    if (!analysis) return
    setAnalysis({ ...analysis, improvements: analysis.improvements.map((item, itemIndex) => itemIndex === index ? { ...item, [key]: value } : item) })
  }

  return (
    <section className="teacher-result-analysis" aria-labelledby={`analysis-${attemptId}`}>
      <div className="teacher-result-analysis-heading">
        <div>
          <span className="eyebrow">LEARNING REPORT</span>
          <h3 id={`analysis-${attemptId}`}>Review the student&apos;s progress</h3>
          <p>AI creates a draft from marked answers. Edit it and accept it before it can be shared.</p>
        </div>
        <span className={`review-status ${review?.status === 'accepted' ? 'is-accepted' : ''}`}>{review?.status === 'accepted' ? 'Teacher approved' : review ? 'Draft · not shared' : 'Not generated'}</span>
      </div>

      {!analysis ? (
        <button className="secondary-button teacher-report-generate" type="button" onClick={() => void requestReport()} disabled={disabled || busy !== null}>
          {busy === 'generate' ? <LoaderCircle size={15} className="spin" /> : <Sparkles size={15} />}
          {busy === 'generate' ? 'Building evidence-based draft…' : 'Generate AI learning report'}
        </button>
      ) : (
        <div className="teacher-report-editor">
          <div className="teacher-report-toolbar">
            <p>Review each suggestion against the student&apos;s marked work.</p>
            <button className="text-button" type="button" onClick={() => void requestReport()} disabled={disabled || busy !== null || review?.status === 'accepted'}>
              <RefreshCw size={13} /> Regenerate draft
            </button>
          </div>
          <label className="form-field">Overall summary<textarea rows={3} maxLength={1200} value={analysis.summary} onChange={event => setAnalysis({ ...analysis, summary: event.target.value })} /></label>
          <div className="teacher-report-columns">
            <fieldset className="teacher-report-fieldset">
              <legend>Strengths</legend>
              {analysis.strengths.length ? analysis.strengths.map((item, index) => (
                <div className="teacher-report-item" key={`strength-${index}`}>
                  <label className="form-field">Strength {index + 1}<input maxLength={100} value={item.title} onChange={event => updateStrength(index, 'title', event.target.value)} /></label>
                  <label className="form-field">Evidence<textarea rows={2} maxLength={600} value={item.detail} onChange={event => updateStrength(index, 'detail', event.target.value)} /></label>
                </div>
              )) : <p className="teacher-report-empty">No strengths were identified from the available evidence.</p>}
            </fieldset>
            <fieldset className="teacher-report-fieldset">
              <legend>Focus areas</legend>
              {analysis.improvements.length ? analysis.improvements.map((item, index) => (
                <div className="teacher-report-item" key={`improvement-${index}`}>
                  <label className="form-field">Topic {index + 1}<input maxLength={120} value={item.topic} onChange={event => updateImprovement(index, 'topic', event.target.value)} /></label>
                  <label className="form-field">What needs work<textarea rows={2} maxLength={600} value={item.issue} onChange={event => updateImprovement(index, 'issue', event.target.value)} /></label>
                  <label className="form-field">Suggested next step<textarea rows={2} maxLength={600} value={item.nextStep} onChange={event => updateImprovement(index, 'nextStep', event.target.value)} /></label>
                </div>
              )) : <p className="teacher-report-empty">No clear improvement areas were identified in this attempt.</p>}
            </fieldset>
          </div>
          <label className="form-field">Study plan<textarea rows={3} maxLength={1500} value={analysis.studyPlan.join('\n')} onChange={event => setAnalysis({ ...analysis, studyPlan: event.target.value.split('\n').map(item => item.trim()).filter(Boolean).slice(0, 5) })} /><small>Use one action per line, up to five actions.</small></label>
          <label className="form-field">Note from teacher<textarea rows={2} maxLength={1200} value={teacherNote} onChange={event => setTeacherNote(event.target.value)} placeholder="Optional personal encouragement or context for the student" /></label>
          {error && <p className="form-error" role="alert">{error}</p>}
          {message && <p className="teacher-report-message" role="status">{message}</p>}
          <div className="teacher-report-actions">
            <button className="secondary-button" type="button" onClick={() => void saveReport(false)} disabled={disabled || busy !== null}>
              {busy === 'save' ? <LoaderCircle size={14} className="spin" /> : <Save size={14} />}
              Save as draft
            </button>
            <button className="primary-button" type="button" onClick={() => void saveReport(true)} disabled={disabled || busy !== null}>
              {busy === 'accept' ? <LoaderCircle size={14} className="spin" /> : <Check size={14} />}
              Accept report
            </button>
          </div>
        </div>
      )}
      {error && !analysis && <p className="form-error" role="alert">{error}</p>}
      {message && !analysis && <p className="teacher-report-message" role="status">{message}</p>}
    </section>
  )
}
