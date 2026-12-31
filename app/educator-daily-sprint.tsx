'use client'

import Link from 'next/link'
import { useState } from 'react'
import useSWR from 'swr'
import { CalendarClock, RefreshCw, Sparkles, Zap } from 'lucide-react'
import { ConfirmDialog, requestJson, Toast, type ToastState } from './educator-ui'
import { MaterialFiles, type ExtractedMaterial } from './educator-material-files'
import { sprintDifficulties, type SprintDifficulty } from '@/lib/teaching-material'

type SyllabusSources = { syllabi: { id: string; class_level: number; subject: string; status: string; chapters: { id: string; title: string }[] }[] }

type SprintOverview = {
  date: string
  classLevel: number
  sourceWarning?: string | null
  set: { id: string; version: number; subject: string; topic: string; nextSubject: string; nextTopic: string; nextDate: string; source: string; grounded: boolean; model: string | null; createdAt: string; questionCount: number; sample: { prompt: string; sourceTag: string }[] } | null
  completion: { started: number; submitted: number; averageScore: number | null }
}
type RegenerateResult = SprintOverview & { source: string; version: number }

const createdFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })
const dateFormat = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
function errorText(cause: unknown) { return cause instanceof Error ? cause.message : 'Something went wrong. Please try again.' }

export function DailySprintPanel() {
  const [classLevel, setClassLevel] = useState(7)
  const { data, error, isLoading, mutate } = useSWR<SprintOverview>(['/api/educator/daily-sprint', classLevel], () => requestJson<SprintOverview>(`/api/educator/daily-sprint?classLevel=${classLevel}`), { shouldRetryOnError: false })
  const { data: sources, error: sourcesError } = useSWR<SyllabusSources>('/api/educator/syllabi', requestJson, { shouldRetryOnError: false })
  const chapters = sources?.syllabi.filter(syllabus => syllabus.status === 'active' && syllabus.class_level === classLevel) ?? []
  const [difficulty, setDifficulty] = useState<SprintDifficulty>('moderate')
  const [chapterId, setChapterId] = useState('')
  const [files, setFiles] = useState<ExtractedMaterial[]>([])
  const [extracting, setExtracting] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState<ToastState>(null)

  async function regenerate() {
    if (busy || extracting) return
    setBusy(true)
    try {
      const result = await requestJson<RegenerateResult>('/api/educator/daily-sprint', { body: { classLevel, difficulty, chapterId: chapterId || undefined, materials: files.map(file => file.text) } })
      await mutate(result, { revalidate: false })
      void mutate()
      setConfirming(false)
      setToast({ tone: 'success', text: `Created version ${result.version} for Class ${classLevel} (AI generated and source-checked).` })
    } catch (cause) {
      setToast({ tone: 'error', text: errorText(cause) })
    } finally { setBusy(false) }
  }

  return <div className="edu-stack">
    <section className="module-card">
      <div className="section-heading">
        <div><h2>Daily Sprint</h2><p>One 10-question set per class each day, generated only from active syllabus content, matching textbook pages, and approved teacher materials. Sets are scope-checked; missing or unreadable sources stop generation instead of using generic questions.</p></div>
        <div className="edu-inline-controls">
          <label className="edu-inline-field">Class
            <select value={classLevel} disabled={busy || extracting || confirming} onChange={event => { setClassLevel(Number(event.target.value)); setChapterId(''); setFiles([]) }}>{Array.from({ length: 12 }, (_, index) => <option key={index + 1} value={index + 1}>Class {index + 1}</option>)}</select>
          </label>
          <button type="button" className="secondary-button" onClick={() => void mutate()} disabled={isLoading || busy || extracting}><RefreshCw size={15} aria-hidden="true" /> Refresh</button>
        </div>
      </div>
      <section className="edu-form" aria-labelledby="sprint-options">
        <div><h3 id="sprint-options">Build your class set</h3><p className="assessment-subtle">Choose a difficulty and reuse a syllabus chapter, attach materials for this run, or do both.</p></div>
        <div className="edu-form-grid">
          <label className="form-field">Difficulty<select value={difficulty} disabled={busy || confirming} onChange={event => setDifficulty(event.target.value as SprintDifficulty)}>{Object.keys(sprintDifficulties).map(level => <option key={level} value={level}>{level[0].toUpperCase() + level.slice(1)}</option>)}</select></label>
          <label className="form-field">Syllabus chapter<select value={chapterId} disabled={busy || confirming || !sources} onChange={event => setChapterId(event.target.value)}><option value="">{files.length ? 'Use uploaded material' : 'Use scheduled topic'}</option>{chapters.map(syllabus => <optgroup key={syllabus.id} label={syllabus.subject}>{syllabus.chapters.map(chapter => <option key={chapter.id} value={chapter.id}>{chapter.title}</option>)}</optgroup>)}</select></label>
        </div>
        {sourcesError && <p role="alert" className="assessment-subtle">Syllabus chapters could not be loaded. You can still add files.</p>}
        <MaterialFiles files={files} onChange={setFiles} onBusy={setExtracting} disabled={busy || confirming} />
      </section>
      {isLoading && <p role="status" className="assessment-subtle">Checking today&apos;s set for Class {classLevel}…</p>}
      {error && <div className="paper-library-error" role="alert"><strong>Could not load today&apos;s Daily Sprint.</strong><span>{errorText(error)}</span><button type="button" className="text-button" onClick={() => void mutate()}>Try again</button></div>}
      {!isLoading && !error && data?.sourceWarning && <div className="paper-library-error" role="alert"><strong>Approved source material needed</strong><span>{data.sourceWarning} Upload curriculum content to a chapter or textbook, or attach a teacher-provided file to make a one-off set.</span><div className="edu-inline-controls"><Link className="text-button" href="/?section=Syllabus%20manager">Open Syllabus Manager</Link><Link className="text-button" href="/?section=Textbook%20library">Open Textbook Library</Link></div></div>}
      {!isLoading && !error && data && !data.set && <div className="module-empty">
        <span className="empty-icon"><Zap size={20} aria-hidden="true" /></span>
        <h3>No set yet for Class {classLevel} today</h3>
        <p>Daily Sprints are scheduled after midnight India time. If today&apos;s set hasn&apos;t been published, you can generate it now or let the first student visit retry.</p>
        <button type="button" className="primary-button" disabled={extracting || busy || Boolean(data.sourceWarning && !files.length)} onClick={() => setConfirming(true)}><Sparkles size={15} aria-hidden="true" /> Generate today&apos;s set</button>
      </div>}
      {!isLoading && !error && data?.set && <>
        <div className="edu-sprint-grid">
          <div className="edu-sprint-tile"><span>Today · Class {data.classLevel}</span><strong>{data.set.subject}</strong><p>{data.set.topic}</p></div>
          <div className="edu-sprint-tile"><span>Next-day reveal (after submission)</span><strong>{data.set.nextSubject}</strong><p>{data.set.nextTopic}</p><small><CalendarClock size={13} aria-hidden="true" /> {dateFormat.format(new Date(`${data.set.nextDate}T00:00:00Z`))}</small></div>
          <div className="edu-sprint-tile"><span>Source</span><strong>{data.set.grounded ? 'AI · source-checked' : 'Older set · needs replacement'}</strong><p>Version {data.set.version} · {data.set.questionCount} questions{data.set.model ? ` · ${data.set.model}` : ''}</p><small>Created {createdFormat.format(new Date(data.set.createdAt))}</small></div>
          <div className="edu-sprint-tile"><span>Completion today</span><strong>{data.completion.submitted} submitted</strong><p>{data.completion.started} started · {data.completion.averageScore === null ? 'no average yet' : `average ${data.completion.averageScore}%`}</p></div>
        </div>
        {data.set.sample.length > 0 && <div className="edu-sprint-sample"><h3>Question preview · all {data.set.questionCount}</h3><ol>{data.set.sample.map((question, index) => <li key={`${index}:${question.prompt}`}><span>{question.prompt}</span><small>{question.sourceTag}</small></li>)}</ol></div>}
        <div className="edu-toolbar">
          <button type="button" className="secondary-button" disabled={extracting || busy} onClick={() => setConfirming(true)}><Sparkles size={15} aria-hidden="true" /> Regenerate today&apos;s set</button>
          <p className="assessment-subtle">Regenerating creates a validated, source-tagged version for every student in Class {classLevel}.</p>
        </div>
      </>}
    </section>
    <ConfirmDialog
      open={confirming}
      title={data?.set ? `Regenerate today’s set for Class ${classLevel}?` : `Generate today’s set for Class ${classLevel}?`}
      description={data?.set
        ? 'A new 10-MCQ version replaces today’s set for every student in this class. Questions are checked against the selected chapter and source material. If validation or AI generation fails, no new version is published.'
        : `A ${difficulty} set of 10 questions will be created from your selected source text and scope-checked. If AI or validation is unavailable, this action won’t publish a new set.`}
      confirmLabel={data?.set ? 'Regenerate set' : 'Generate set'}
      busy={busy}
      onConfirm={() => void regenerate()}
      onCancel={() => { if (!busy) setConfirming(false) }}
    />
    <Toast toast={toast} onDismiss={() => setToast(null)} />
  </div>
}
