'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AlertTriangle, ArrowDownUp, ArrowRight, BookOpen, BrainCircuit, FileCheck2, FileText, GraduationCap, Library, MoreHorizontal, Plus, ShieldCheck, X } from 'lucide-react'
import { duplicatePaper } from './actions'
import { RecordDeleteButton } from './record-delete-button'
import { sectionHref } from './educator-shell'

type Paper = { id: string; title: string; subject: string; class_level: number; total_marks: number; status: string; question_count: number; created_at: string }
type Assessment = { id: string; title: string; paper_id: string; paper_title: string; status: string; starts_at: string | null; ends_at: string | null; access_code_expires_at: string | null; has_access_code: boolean; results_released: boolean; created_at: string; question_pdf_path: string | null; assignment_count: number; assigned_student_ids: string[]; attempts_count: number; paper_class_level: number | null }
type Textbook = { id: string; title: string; subject: string; class_level: number; status: string; page_count: number; created_at: string }
type Student = { id: string; student_id: string; full_name: string; class_level: number; section: string; email: string | null; is_active: boolean; created_at: string }

type Props = {
  papers: Paper[]
  papersCount: number
  paperReviewCount: number
  textbooks: Textbook[]
  students: Student[]
  studentsCount: number
  assessmentsCount: number
  assessments: Assessment[]
  onCreate: () => void
}

const workspaceTimeZone = 'Asia/Kolkata'
const assessmentPriority: Record<string, number> = { live: 0, closed: 1, scheduled: 2, draft: 3 }

export function EducatorOverview({ papers, papersCount, paperReviewCount, textbooks, students, studentsCount, assessmentsCount, assessments, onCreate }: Props) {
  const [showAiNotice, setShowAiNotice] = useState(true)
  const activeStudents = students.filter(student => student.is_active).length
  const readyTextbooks = textbooks.filter(book => book.status === 'ready').length
  const liveAssessments = assessments.filter(assessment => assessment.status === 'live').length
  const draftAssessments = assessments.filter(assessment => assessment.status === 'draft').length
  const closedForReview = assessments.filter(assessment => assessment.status === 'closed' && !assessment.results_released).length
  const assessmentSummary = [
    liveAssessments ? `${liveAssessments} live` : '',
    draftAssessments ? `${draftAssessments} draft` : '',
    closedForReview ? `${closedForReview} to review` : '',
  ].filter(Boolean).join(' · ') || 'No assessment follow-ups'

  const stats = [
    { label: 'Question papers', value: papersCount, detail: paperReviewCount ? `${paperReviewCount} awaiting review` : 'No papers awaiting review', icon: FileText, tone: 'papers', href: sectionHref('Question papers') },
    { label: 'Textbooks', value: textbooks.length, detail: readyTextbooks ? `${readyTextbooks} ready to use` : textbooks.length ? 'Sources processing' : 'Upload your first chapter', icon: BookOpen, tone: 'books', href: sectionHref('Textbook library') },
    { label: 'Students', value: studentsCount, detail: activeStudents ? `${activeStudents} active in roster` : 'No active student accounts', icon: GraduationCap, tone: 'students', href: sectionHref('Students') },
    { label: 'Assessments', value: assessmentsCount, detail: assessmentSummary, icon: FileCheck2, tone: 'assessments', href: sectionHref('Online assessments') },
  ]

  return <>
    <div className="welcome-row">
      <div>
        <div className="eyebrow">{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: workspaceTimeZone }).toUpperCase()}</div>
        <h1 className="font-serif text-balance">Educator workspace</h1>
        <p className="welcome-subtitle">Your papers, classes and the next steps that need attention.</p>
      </div>
      <button className="primary-button create-button" onClick={onCreate}><Plus size={17} aria-hidden="true" /> Create a paper</button>
    </div>

    <section className="stat-grid" aria-label="Workspace summary">
      {stats.map(item => <Link className="stat-card" href={item.href} key={item.label}>
        <span className={`stat-icon ${item.tone}`}><item.icon size={19} strokeWidth={1.8} aria-hidden="true" /></span>
        <span className="stat-arrow" aria-hidden="true"><ArrowRight size={16} /></span>
        <strong className="stat-value tabular-nums">{item.value}</strong>
        <span className="stat-label">{item.label}</span>
        <span className="stat-detail">{item.detail}</span>
      </Link>)}
    </section>

    <section className="paper-section assessment-attention" aria-labelledby="attention-heading">
      <div className="section-heading">
        <div><h2 id="attention-heading">Assessments needing attention</h2><p>Live activity and the next actions for your classes.</p></div>
        <Link className="text-button" href={sectionHref('Online assessments')}>All assessments <span aria-hidden="true">→</span></Link>
      </div>
      <AssessmentAttention assessments={assessments} />
    </section>

    <RecentPapers papers={papers} onCreate={onCreate} />

    <section className="textbook-quick-action" aria-label="Textbook library quick actions">
      <span className="quick-action-icon"><Library size={19} aria-hidden="true" /></span>
      <p><strong>Build from trusted source material.</strong> Upload a chapter and turn it into a reviewed paper.</p>
      <div className="quick-action-links">
        <Link className="secondary-button quick-upload-link" href={sectionHref('Textbook library')}>Upload chapter</Link>
        <Link className="text-button" href={sectionHref('Textbook library')}>Explore library <span aria-hidden="true">→</span></Link>
      </div>
    </section>

    {showAiNotice && <div className="ai-config-callout" role="status">
      <BrainCircuit size={17} aria-hidden="true" />
      <span>AI generation is off until your model is configured.</span>
      <Link href={sectionHref('AI settings')}>Open AI settings <span aria-hidden="true">→</span></Link>
      <button type="button" onClick={() => setShowAiNotice(false)} aria-label="Dismiss AI configuration notice"><X size={16} /></button>
    </div>}
    <p className="trust-strip"><ShieldCheck size={15} aria-hidden="true" /><span>Educator review is required before questions are shared with students.</span></p>
  </>
}

function AssessmentAttention({ assessments }: { assessments: Assessment[] }) {
  const items = assessments
    .filter(assessment => ['draft', 'live', 'scheduled'].includes(assessment.status) || (assessment.status === 'closed' && !assessment.results_released))
    .sort((left, right) => (assessmentPriority[left.status] ?? 4) - (assessmentPriority[right.status] ?? 4))
    .slice(0, 3)

  if (!items.length) return <div className="overview-assessment-empty"><strong>No assessment follow-ups right now.</strong><span>New activity will appear here when an assessment needs your attention.</span></div>

  return <div className="overview-assessment-list">{items.map(assessment => {
    const closed = assessment.status === 'closed'
    const detail = closed
      ? assessment.attempts_count ? 'Review submissions and release results when grading is complete.' : 'Waiting for student submissions before results can be released.'
      : assessment.status === 'draft'
        ? 'Finish setup, confirm recipients, then publish when ready.'
        : assessment.status === 'scheduled'
          ? `Scheduled to open ${assessment.starts_at ? new Date(assessment.starts_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: workspaceTimeZone }) : 'soon'}.`
          : 'Monitor student progress and submissions.'
    const action = closed ? 'Review results' : assessment.status === 'draft' ? 'Finish setup' : assessment.status === 'scheduled' ? 'View schedule' : 'Monitor attempts'
    const href = closed ? `/assessments/${assessment.id}/results` : assessment.status === 'draft' ? `/?section=Online%20assessments#assessment-${assessment.id}` : `/assessments/${assessment.id}/results`
    const attempts = `${assessment.attempts_count} ${assessment.attempts_count === 1 ? 'attempt' : 'attempts'}`
    const assignments = `${assessment.assignment_count} ${assessment.assignment_count === 1 ? 'student' : 'students'} assigned`

    return <article className={`overview-assessment-row assessment-${assessment.status}`} key={assessment.id}>
      <div className="overview-assessment-copy">
        <strong>{assessment.title}</strong>
        <span>{assessment.paper_title} · {assignments} · {attempts}</span>
        <p>{detail}</p>
      </div>
      <span className={`status-pill status-${assessment.status}`}><span className="assessment-status-dot" aria-hidden="true" />{assessment.status}</span>
      <Link className="text-button assessment-row-action" href={href}>{action} <span aria-hidden="true">→</span></Link>
    </article>
  })}</div>
}

function RecentPapers({ papers, onCreate }: { papers: Paper[]; onCreate: () => void }) {
  const [filter, setFilter] = useState<'all' | 'approved' | 'review'>('all')
  const [newestFirst, setNewestFirst] = useState(true)
  const filteredPapers = papers
    .filter(paper => filter === 'all' || paper.status === filter)
    .sort((left, right) => (new Date(left.created_at).getTime() - new Date(right.created_at).getTime()) * (newestFirst ? -1 : 1))
    .slice(0, 5)

  return <section className="paper-section recent-papers-section" aria-labelledby="recent-papers-heading">
    <div className="section-heading recent-papers-heading">
      <div><h2 id="recent-papers-heading">Recent papers</h2><p>Your latest drafts and assessments.</p></div>
      <Link className="text-button" href={sectionHref('Question papers')}>View all papers <span aria-hidden="true">→</span></Link>
    </div>
    <div className="paper-table-card">
      <div className="paper-table-toolbar">
        <div className="paper-filter-pills" role="group" aria-label="Filter recent papers">
          {(['all', 'approved', 'review'] as const).map(value => <button key={value} type="button" aria-pressed={filter === value} className={filter === value ? 'paper-filter-active' : ''} onClick={() => setFilter(value)}>{value === 'all' ? 'All' : value[0].toUpperCase() + value.slice(1)}</button>)}
        </div>
        <button type="button" className="paper-sort-button" onClick={() => setNewestFirst(value => !value)} aria-label={`Sort by ${newestFirst ? 'oldest' : 'newest'} first`}><ArrowDownUp size={14} aria-hidden="true" /> {newestFirst ? 'Newest' : 'Oldest'}</button>
      </div>
      {filteredPapers.length ? <div className="paper-table-wrap"><table className="paper-table">
        <thead><tr><th>Paper</th><th>Class</th><th className="numeric-column">Questions</th><th className="numeric-column">Marks</th><th>Status</th><th>Created</th><th><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>{filteredPapers.map(paper => {
          const lowQuestionCount = paper.total_marks >= 30 && paper.question_count <= 2
          const created = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: workspaceTimeZone }).format(new Date(paper.created_at))
          const subjectTone = /english/i.test(paper.subject) ? 'subject-english' : /math/i.test(paper.subject) ? 'subject-mathematics' : /physics/i.test(paper.subject) ? 'subject-physics' : 'subject-neutral'
          return <tr key={paper.id} className="paper-table-row">
            <td data-label="Paper" className="paper-main-cell"><Link className="paper-row-main" href={`/papers/${paper.id}`} aria-label={`Open ${paper.title}, ${paper.subject}, Class ${paper.class_level}`}><span className={`paper-subject-badge ${subjectTone}`}>{paper.subject}</span><div className="paper-name"><div><strong>{paper.title}</strong><small>Class {paper.class_level} · {paper.question_count} {paper.question_count === 1 ? 'question' : 'questions'} · {paper.total_marks} marks · #{paper.id.slice(0, 6)}</small></div>{lowQuestionCount && <span className="paper-review-warning" title={`Only ${paper.question_count} questions account for ${paper.total_marks} marks; review the distribution.`}><AlertTriangle size={15} aria-hidden="true" /><span className="sr-only">Review question and mark balance</span></span>}</div><span className="mobile-paper-status"><span className={`status-pill status-${paper.status}`}>{paper.status}</span></span></Link></td>
            <td data-label="Class">Class {paper.class_level}</td>
            <td data-label="Questions" className="numeric-column">{paper.question_count}</td>
            <td data-label="Marks" className="numeric-column">{paper.total_marks}</td>
            <td data-label="Status"><span className={`status-pill status-${paper.status}`}>{paper.status}</span></td>
            <td data-label="Created"><time dateTime={paper.created_at}>{created}</time></td>
            <td data-label="Actions" className="paper-actions-cell"><PaperActions paper={paper} /></td>
          </tr>
        })}</tbody>
      </table></div> : papers.length ? <div className="paper-filter-empty"><strong>No {filter === 'all' ? '' : `${filter} `}papers in this recent set.</strong><span>Clear the filter or view the complete paper library.</span><button type="button" className="text-button" onClick={() => setFilter('all')}>Show all recent papers <span aria-hidden="true">→</span></button></div> : <div className="empty-papers"><span className="empty-icon"><FileText size={19} aria-hidden="true" /></span><div><strong>Your first paper starts here</strong><p>Create a draft, then add chapters and a question blueprint.</p></div><button className="secondary-button" onClick={onCreate}>Create a draft <Plus size={15} aria-hidden="true" /></button></div>}
    </div>
  </section>
}

function PaperActions({ paper }: { paper: Paper }) {
  return <details className="paper-row-menu">
    <summary aria-label={`More actions for ${paper.title}`} title="More paper actions"><MoreHorizontal size={18} aria-hidden="true" /></summary>
    <div className="paper-menu-panel">
      <DuplicatePaperButton paperId={paper.id} />
      {paper.status === 'approved' ? <Link href={`/papers/${paper.id}`}><FileCheck2 size={14} aria-hidden="true" /> Create assessment</Link> : <span className="paper-menu-disabled" title="Approve this paper before creating an assessment"><FileCheck2 size={14} aria-hidden="true" /> Create assessment</span>}
      <RecordDeleteButton kind="paper" id={paper.id} label={paper.title} />
    </div>
  </details>
}

function DuplicatePaperButton({ paperId }: { paperId: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function duplicate() {
    setBusy(true)
    setError('')
    try {
      const result = await duplicatePaper(paperId)
      if (result.error || !result.id) throw new Error(result.error || 'Could not duplicate this paper.')
      router.push(`/papers/${result.id}`)
      router.refresh()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not duplicate this paper.')
    } finally {
      setBusy(false)
    }
  }

  return <div className="paper-menu-duplicate"><button type="button" onClick={() => void duplicate()} disabled={busy}><FileText size={14} aria-hidden="true" /> {busy ? 'Duplicating…' : 'Duplicate'}</button>{error && <span role="alert">{error}</span>}</div>
}
