'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Fragment } from 'react'
import { AlertCircle, Check, CircleHelp, LoaderCircle, Save, Sparkles, Trash2 } from 'lucide-react'
import { QuestionText } from '@/components/question-text'
import { QuestionEditForm, type QuestionChanges } from './question-edit-form'

type Paper = { id: string; title: string; board: string; class_level: number; subject: string; exam_type: string; total_marks: number; duration_minutes: number; status: string; question_count: number }
type Textbook = { id: string; title: string; board: string; class_level: number; subject: string; medium: string; page_count: number; status: string }
type Question = { id: string; question_text: string; question_type: string; options: unknown; correct_answer: string | null; explanation: string | null; marking_scheme: string | null; marks: number; difficulty: string; chapter: string | null; topic: string | null; source_page: number | null; section_heading: string | null; learning_objective: string | null; approval_status: string; verification_status: string }
const types = ['MCQ', 'Short answer', 'Long answer', 'True/False', 'Fill in the blank', 'Assertion-Reason', 'Match the following', 'Case-based']

function PaperSourceUpload({ paper, onReady, onLibraryChange, purpose = 'source' }: { paper: Paper; onReady: (textbook: Textbook) => void; onLibraryChange: () => void; purpose?: 'source' | 'question-paper' }) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [title, setTitle] = useState('')
  const [medium, setMedium] = useState('English')
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [isError, setIsError] = useState(false)

  async function upload() {
    if (!file) {
      setIsError(true)
      setMessage('Choose a PDF or page image first.')
      return
    }
    setBusy(true)
    setIsError(false)
    setMessage('')
    let saved = false
    try {
      const body = new FormData()
      body.set('file', file)
      body.set('title', title.trim() || file.name.replace(/\.[^.]+$/, ''))
      body.set('board', paper.board)
      body.set('class_level', String(paper.class_level))
      body.set('subject', paper.subject)
      body.set('medium', medium)
      const response = await fetch('/api/textbooks', { method: 'POST', body })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'The document could not be uploaded.')
      saved = true
      const parseResponse = await fetch(`/api/textbooks/${result.textbook.id}/parse${purpose === 'question-paper' ? '?format=exam' : ''}`, { method: 'POST' })
      const parseResult = await parseResponse.json()
      if (!parseResponse.ok || !parseResult.parsedPages) throw new Error(parseResult.error || 'No readable pages were extracted.')
      onReady({ ...result.textbook, board: paper.board, class_level: paper.class_level, subject: paper.subject, medium, page_count: parseResult.parsedPages, status: 'ready' })
      onLibraryChange()
      setMessage(purpose === 'question-paper' ? `${parseResult.parsedPages} readable of ${parseResult.processedPages} processed PDF pages extracted${parseResult.truncated ? `; only the first ${parseResult.limit} of ${parseResult.pageCount} file pages were processed` : ''}. The PDF is ready to import as draft questions.` : `${parseResult.parsedPages} readable pages extracted${parseResult.truncated ? ` (first ${parseResult.limit} of ${parseResult.pageCount} file pages)` : ''}. This source is selected for your paper.`)
      setTitle('')
      setFile(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
    } catch (error) {
      setIsError(true)
      const detail = error instanceof Error ? error.message : 'Upload or extraction failed.'
      setMessage(saved ? `Saved to your library, but extraction did not finish: ${detail}` : detail)
      if (saved) onLibraryChange()
    } finally {
      setBusy(false)
    }
  }

  return <details className="source-upload"><summary>{purpose === 'question-paper' ? 'Upload an existing exam PDF' : 'Or upload a PDF or page image for this paper'}</summary><div className="source-upload-form">
    <label className="form-field">Document title <span className="student-edit-hint">Optional</span><input value={title} onChange={event => setTitle(event.target.value)} maxLength={160} placeholder="Uses the filename if left blank" /></label>
    <label className="form-field">{purpose === 'question-paper' ? 'PDF language' : 'Textbook language'}<select value={medium} onChange={event => setMedium(event.target.value)}><option>English</option><option>Hindi</option><option>Bengali</option><option>Other</option></select></label>
    <p className="source-upload-meta">{purpose === 'question-paper' ? 'The private PDF will be extracted, then imported questions will remain unapproved until you review them.' : `This upload will be tagged ${paper.board} · Class ${paper.class_level} · ${paper.subject} and extracted immediately.`}</p>
    <label className="file-drop"><span><strong>Choose source file</strong><small>{purpose === 'question-paper' ? 'PDF only · up to 25 MB' : 'PDF, JPEG or PNG · up to 25 MB'}</small></span><input ref={fileInputRef} type="file" accept={purpose === 'question-paper' ? 'application/pdf' : 'application/pdf,image/jpeg,image/png'} onChange={event => setFile(event.target.files?.[0] ?? null)} /></label>
    {message && <p className={isError ? 'upload-message error' : 'upload-message'} role={isError ? 'alert' : 'status'}>{message}</p>}
    <button className="primary-button" type="button" onClick={upload} disabled={busy}>{busy ? 'Uploading and extracting…' : purpose === 'question-paper' ? 'Upload and extract PDF' : 'Upload and extract source'}</button>
  </div></details>
}

function ManualQuestionForm({ paperId, onSaved }: { paperId: string; onSaved: (count: number) => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const values = new FormData(form)
    const type = String(values.get('question_type'))
    const options = type === 'MCQ'
      ? String(values.get('options') || '').split('\n').map(value => value.trim()).filter(Boolean).map((text, index) => ({ label: String.fromCharCode(65 + index), text }))
      : []
    setBusy(true)
    setError('')
    try {
      const response = await fetch(`/api/papers/${paperId}/questions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question_text: values.get('question_text'), question_type: type, options,
          correct_answer: values.get('correct_answer'), explanation: values.get('explanation'),
          marking_scheme: values.get('marking_scheme'), marks: Number(values.get('marks')),
          difficulty: values.get('difficulty'), chapter: values.get('chapter'), topic: values.get('topic'),
          learning_objective: values.get('learning_objective'),
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Question could not be saved.')
      form.reset()
      onSaved(result.questionCount)
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Question could not be saved.')
    } finally {
      setBusy(false)
    }
  }

  return <form className="blueprint-form manual-question-form" onSubmit={submit}>
    <p className="manual-intro">Write a question yourself. It will be added as a draft and must be reviewed before the paper can be finalized.</p>
    <label className="form-field blueprint-wide">Question<textarea name="question_text" required minLength={8} maxLength={3000} rows={4} placeholder="Enter the question" /></label>
    <div className="manual-form-grid">
      <label className="form-field">Question format<select name="question_type">{types.map(type => <option key={type}>{type}</option>)}</select></label>
      <label className="form-field">Marks<input name="marks" type="number" min="0.25" max="100" step="0.25" defaultValue="1" required /></label>
      <label className="form-field">Difficulty<select name="difficulty"><option>Easy</option><option>Moderate</option><option>Difficult</option></select></label>
    </div>
    <label className="form-field blueprint-wide">Answer options <small>For MCQ only; enter one option per line (at least two).</small><textarea name="options" rows={3} placeholder={'First option\nSecond option'} /></label>
    <label className="form-field blueprint-wide">Suggested answer<input name="correct_answer" maxLength={3000} placeholder="Answer or expected response" /></label>
    <label className="form-field blueprint-wide">Explanation <small>Optional</small><textarea name="explanation" rows={2} maxLength={4000} /></label>
    <label className="form-field blueprint-wide">Marking scheme <small>Optional</small><textarea name="marking_scheme" rows={2} maxLength={4000} /></label>
    <div className="manual-form-grid">
      <label className="form-field">Chapter <small>Optional</small><input name="chapter" maxLength={180} /></label>
      <label className="form-field">Topic <small>Optional</small><input name="topic" maxLength={180} /></label>
    </div>
    <label className="form-field blueprint-wide">Learning objective <small>Optional</small><input name="learning_objective" maxLength={500} placeholder="What should students demonstrate?" /></label>
    {error && <p className="form-error" role="alert">{error}</p>}
    <button className="primary-button generate-button" type="submit" disabled={busy}>{busy ? <><LoaderCircle size={15} className="spin" /> Saving question…</> : <><Save size={15} /> Add question to paper</>}</button>
  </form>
}

export function PaperReviewWorkspace({ paper, textbooks, initialQuestions }: { paper: Paper; textbooks: Textbook[]; initialQuestions: Question[] }) {
  const router = useRouter()
  const [availableTextbooks, setAvailableTextbooks] = useState(textbooks)
  const [selectedTextbookIds, setSelectedTextbookIds] = useState<string[]>(() => (textbooks[0] ? [textbooks[0].id] : []))
  const [blueprint, setBlueprint] = useState<Record<string, { count: number; marks: number }>>(() => Object.fromEntries(types.map(type => [type, { count: type === 'MCQ' ? 10 : 0, marks: type === 'MCQ' ? 1 : 2 }])))
  const [difficulty, setDifficulty] = useState({ easy: 30, moderate: 50, difficult: 20 })
  const questionCount = Object.values(blueprint).reduce((total, item) => total + item.count, 0)
  const [creationMode, setCreationMode] = useState<'ai' | 'manual' | 'import'>('ai')
  const [importSource, setImportSource] = useState<Textbook | null>(null)
  const [importing, setImporting] = useState(false)
  const [generationMode, setGenerationMode] = useState<'textbook' | 'topic'>('textbook')
  const [topicPrompt, setTopicPrompt] = useState('')
  const [questions, setQuestions] = useState(initialQuestions)
  const [editingId, setEditingId] = useState<string | null>(null)
  const editable = paper.status === 'draft' || paper.status === 'review'
  const [decisions, setDecisions] = useState<Record<string, 'approved' | 'rejected' | 'pending'>>({})
  const [generating, setGenerating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [isError, setIsError] = useState(false)

  useEffect(() => {
    setQuestions(initialQuestions)
    setDecisions(Object.fromEntries(initialQuestions.map(question => [question.id, question.approval_status as 'approved' | 'rejected' | 'pending'])))
  }, [initialQuestions])

  useEffect(() => {
    setAvailableTextbooks(textbooks)
    setSelectedTextbookIds(current => (current.length || !textbooks[0] ? current : [textbooks[0].id]))
  }, [textbooks])

  const matchingTextbooks = availableTextbooks.filter(textbook =>
    textbook.class_level === paper.class_level && textbook.subject.trim().toLocaleLowerCase() === paper.subject.trim().toLocaleLowerCase(),
  )

  const selectedSources = matchingTextbooks.filter(textbook => selectedTextbookIds.includes(textbook.id))

  async function generate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setGenerating(true)
    setMessage('')
    setIsError(false)
    try {
      const response = await fetch('/api/ai/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paperId: paper.id, mode: generationMode, textbookIds: generationMode === 'textbook' ? selectedSources.map(textbook => textbook.id) : undefined, topicPrompt: generationMode === 'topic' ? topicPrompt : undefined, blueprint, difficulty }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Question generation failed.')
      setMessage(`${result.questions.length} questions generated. ${result.quality.flaggedCount} flagged for extra review. Every item remains unapproved.${generationMode === 'topic' && result.researchGrounded === false ? ' Web research was unavailable, so the questions use an AI background brief without web-verified citations. Please verify facts before approval.' : ''}`)
      router.refresh()
    } catch (error) {
      setIsError(true)
      setMessage(error instanceof Error ? error.message : 'Question generation failed.')
    } finally {
      setGenerating(false)
    }
  }

  async function importExistingQuestions() {
    if (!importSource || importing || questions.length > 0) return
    setImporting(true)
    setMessage('')
    setIsError(false)
    try {
      const response = await fetch(`/api/papers/${paper.id}/import-questions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ textbookId: importSource.id }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || 'Questions could not be imported from this PDF.')
      setMessage(`${result.importedCount} questions imported · ${result.totalMarks} total marks. Use Edit question to correct wording, marks, underlines, or section headings before approval.${result.questionsWithoutAnswers ? ` ${result.questionsWithoutAnswers} have no printed answer key and will need manual grading after submission.` : ''} Then create an assessment and assign only the intended student in Online assessments.`)
      router.refresh()
    } catch (error) {
      setIsError(true)
      setMessage(error instanceof Error ? error.message : 'Questions could not be imported from this PDF.')
    } finally {
      setImporting(false)
    }
  }

  async function saveQuestion(questionId: string, changes: QuestionChanges) {
    setSaving(true)
    try {
      const response = await fetch(`/api/papers/${paper.id}/questions`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ questionId, changes }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || 'Question changes could not be saved.')
      setQuestions(current => current.map(question => question.id === questionId ? { ...question, ...changes, section_heading: changes.section_heading || null, approval_status: 'pending', verification_status: 'requires_review' } : question))
      setDecisions(current => ({ ...current, [questionId]: 'pending' }))
      setEditingId(null)
      setIsError(false)
      setMessage(`Question updated and returned to review. Paper total: ${result.marksTotal} marks.`)
      router.refresh()
    } finally {
      setSaving(false)
    }
  }

  async function removeRejectedQuestion(questionId: string) {
    if (!window.confirm('Remove this rejected question from the draft?')) return
    setSaving(true)
    setMessage('')
    setIsError(false)
    try {
      const response = await fetch(`/api/papers/${paper.id}/questions`, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ questionId }) })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || 'The rejected question could not be removed.')
      setQuestions(current => current.filter(question => question.id !== questionId))
      setDecisions(current => { const next = { ...current }; delete next[questionId]; return next })
      setMessage(`Rejected question removed. Paper status: ${result.paperStatus}.`)
      router.refresh()
    } catch (error) {
      setIsError(true)
      setMessage(error instanceof Error ? error.message : 'The rejected question could not be removed.')
    } finally {
      setSaving(false)
    }
  }

  async function saveReview(decisionsOverride?: Array<{ id: string; status: 'approved' | 'rejected' | 'pending' }>) {
    const pendingDecisions = decisionsOverride ?? questions.filter(question => decisions[question.id] && question.approval_status !== decisions[question.id]).map(question => ({ id: question.id, status: decisions[question.id] }))
    if (!pendingDecisions.length) {
      setIsError(false)
      setMessage('No review decisions have changed.')
      return
    }
    setSaving(true)
    setMessage('')
    setIsError(false)
    try {
      const response = await fetch(`/api/papers/${paper.id}/questions`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ decisions: pendingDecisions }) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Review decisions could not be saved.')
      setMessage(`${result.saved} review decisions saved. Paper status: ${result.paperStatus}. Total: ${result.marksTotal} marks.`)
      router.refresh()
    } catch (error) {
      setIsError(true)
      setMessage(error instanceof Error ? error.message : 'Review decisions could not be saved.')
    } finally {
      setSaving(false)
    }
  }

  return <div className="review-layout">
    <section className="blueprint-card"><div className="blueprint-title"><span className="blueprint-icon"><Sparkles size={17} /></span><div><h2>Create questions</h2><p>Generate, import an exam PDF, or write questions yourself.</p></div></div>
      <div className="creation-mode-switch" role="group" aria-label="Question creation method"><button type="button" className={creationMode === 'ai' ? 'creation-mode-active' : ''} aria-pressed={creationMode === 'ai'} onClick={() => setCreationMode('ai')}><Sparkles size={14} /> With AI</button><button type="button" className={creationMode === 'import' ? 'creation-mode-active' : ''} aria-pressed={creationMode === 'import'} onClick={() => setCreationMode('import')}>Import PDF</button><button type="button" className={creationMode === 'manual' ? 'creation-mode-active' : ''} aria-pressed={creationMode === 'manual'} onClick={() => setCreationMode('manual')}>Write manually</button></div>
      {creationMode === 'import' ? <div className="blueprint-form"><p className="manual-intro">Import the questions already printed in an exam PDF. AI only transcribes the source; it does not invent missing questions or answer keys. Imported questions stay unapproved until you review them.</p>{questions.length > 0 ? <div className="blueprint-empty"><AlertCircle size={16} /><span>This paper already has questions. Create a new draft to import a complete PDF without duplicating or mixing questions.</span></div> : importSource ? <><p className="source-upload-meta">Selected PDF: {importSource.title} · {importSource.page_count} readable pages</p><button className="secondary-button" type="button" onClick={() => setImportSource(null)} disabled={importing}>Choose a different PDF</button><button className="primary-button generate-button" type="button" onClick={() => void importExistingQuestions()} disabled={importing}>{importing ? <><LoaderCircle size={15} className="spin" /> Importing questions…</> : 'Import existing questions'}</button></> : <PaperSourceUpload paper={paper} purpose="question-paper" onReady={textbook => setImportSource(textbook)} onLibraryChange={() => router.refresh()} />}</div> : creationMode === 'manual' ? <ManualQuestionForm paperId={paper.id} onSaved={count => { setMessage(`Manual question added. This paper now has ${count} questions, all awaiting review.`); setIsError(false); router.refresh() }} /> : <form className="blueprint-form" onSubmit={generate}>
        <label className="form-field">Question source<select value={generationMode} onChange={event => setGenerationMode(event.target.value as 'textbook' | 'topic')}><option value="textbook">Use a textbook or uploaded material</option><option value="topic">Use a topic (web research when available)</option></select></label>
        {generationMode === 'textbook' ? <>
          <fieldset className="source-picker"><legend>Chapters and sources <small>Select one or more. Questions are spread across the chosen chapters.</small></legend>{matchingTextbooks.map(textbook => <label className="source-option" key={textbook.id}><input type="checkbox" checked={selectedTextbookIds.includes(textbook.id)} onChange={event => setSelectedTextbookIds(current => event.target.checked ? [...current, textbook.id] : current.filter(id => id !== textbook.id))} /><span><strong>{textbook.title}</strong><small>Class {textbook.class_level} · {textbook.subject} · {textbook.page_count} readable pages</small></span></label>)}</fieldset>
          {selectedSources.length > 1 && <p className="source-upload-meta">{selectedSources.length} chapters selected · {selectedSources.reduce((total, source) => total + source.page_count, 0)} readable pages in total</p>}
          {!matchingTextbooks.length && <div className="blueprint-empty"><AlertCircle size={16} /><span>No ready source matches this paper yet. Choose or upload a Class {paper.class_level} {paper.subject} document below.</span></div>}
          <PaperSourceUpload paper={paper} onReady={textbook => { setAvailableTextbooks(current => [textbook, ...current]); setSelectedTextbookIds(current => [...current, textbook.id]) }} onLibraryChange={() => router.refresh()} />
        </> : <label className="form-field">Topic or learning objectives<textarea value={topicPrompt} onChange={event => setTopicPrompt(event.target.value)} required minLength={4} maxLength={500} rows={3} placeholder="For example: photosynthesis, the water cycle, or causes of the French Revolution" /><small>We&apos;ll use trustworthy online sources when available. If web research is unavailable, generation continues from an AI background brief without verified citations. Review every question before use.</small></label>}
        <div className="form-field blueprint-wide"><span>Choose question types, counts and marks</span><div className="difficulty-grid question-type-grid">{types.map(type => <div className="difficulty-input" key={type}><span>{type}{type === 'MCQ' ? ' · 1 mark each' : ''}</span><div><label className="sr-only" htmlFor={`count-${type}`}>{type} question count</label><input id={`count-${type}`} aria-label={`${type} question count`} type="number" min={0} max={30} value={blueprint[type].count} onChange={event => setBlueprint(current => ({ ...current, [type]: { ...current[type], count: Math.max(0, Math.min(30, Number(event.target.value) || 0)) } }))} /><span>questions</span>{type !== 'MCQ' && <><label className="sr-only" htmlFor={`marks-${type}`}>{type} marks per question</label><input id={`marks-${type}`} aria-label={`${type} marks per question`} type="number" min={1} max={100} step="1" value={blueprint[type].marks} onChange={event => setBlueprint(current => ({ ...current, [type]: { ...current[type], marks: Math.max(1, Math.min(100, Number(event.target.value) || 1)) } }))} /><span>marks each</span></>}</div></div>)}</div><span className="difficulty-total">{questionCount} questions · {Object.entries(blueprint).reduce((total, [type, item]) => total + item.count * (type === 'MCQ' ? 1 : item.marks), 0)} total marks</span></div>
        <div className="form-field blueprint-wide"><span>Difficulty mix <small>Must total 100%</small></span><div className="difficulty-grid">{(['easy', 'moderate', 'difficult'] as const).map(level => <label key={level} className="difficulty-input"><span>{level}</span><div><input type="number" min={0} max={100} value={difficulty[level]} onChange={event => setDifficulty(current => ({ ...current, [level]: Number(event.target.value) }))} /><span>%</span></div></label>)}</div><span className={`difficulty-total ${difficulty.easy + difficulty.moderate + difficulty.difficult === 100 ? '' : 'invalid-total'}`}>Total: {difficulty.easy + difficulty.moderate + difficulty.difficult}%</span></div>
        <div className="blueprint-note"><CircleHelp size={15} /><span>{generationMode === 'topic' ? 'Verified web sources are included when available; fallback topic briefs are clearly labeled and have no web citations.' : 'Generated questions cite extracted source pages.'} AI quality checks are a second pass, not a substitute for your review.</span></div>
        {message && <p className={isError ? 'form-error' : 'inline-success'} role={isError ? 'alert' : 'status'}>{message}</p>}
        <button className="primary-button generate-button" type="submit" disabled={generating || (generationMode === 'textbook' ? !selectedSources.length : topicPrompt.trim().length < 4) || questionCount < 1 || questionCount > 30 || difficulty.easy + difficulty.moderate + difficulty.difficult !== 100}>{generating ? <><LoaderCircle size={15} className="spin" /> Analyzing source and drafting…</> : <><Sparkles size={15} /> Generate questions for review</>}</button>
      </form>}
    </section>
    <section className="generated-section"><div className="generated-heading"><div><h2>Review questions</h2><p>{questions.length} questions · {questions.reduce((total, question) => total + Number(question.marks), 0)} / {paper.total_marks} marks · {questions.filter(question => question.approval_status === 'approved').length} approved · {questions.filter(question => question.approval_status === 'pending').length} awaiting review</p></div>{editable && questions.length > 0 && <div className="review-bulk-actions">{questions.some(question => question.approval_status !== 'approved' || decisions[question.id] !== 'approved') && <button className="secondary-button" type="button" onClick={() => { const allApproved = questions.map(question => ({ id: question.id, status: 'approved' as const })); void saveReview(allApproved) }} disabled={saving || editingId !== null}>{saving ? <LoaderCircle size={14} className="spin" /> : <Check size={14} />}Approve all {questions.length}</button>}<button className="primary-button" onClick={() => void saveReview()} disabled={saving || editingId !== null}>{saving ? <LoaderCircle size={14} className="spin" /> : <Save size={14} />}{saving ? 'Saving…' : 'Save decisions'}</button></div>}</div>
      {message && <p className={`review-message ${isError ? 'form-error' : 'inline-success'}`} role={isError ? 'alert' : 'status'}>{message}</p>}
      {!questions.length ? <div className="questions-empty"><span><CircleHelp size={18} /></span><strong>Your questions will appear here</strong><p>Generate questions with AI, import an existing exam PDF, or switch to manual mode to write your own.</p></div> : <div className="question-list">{questions.map((question, index) => {
        const options = Array.isArray(question.options) ? question.options as Array<{ label?: string; text?: string }> : []
        const decision = decisions[question.id] ?? question.approval_status
        const showHeading = question.section_heading && question.section_heading !== questions[index - 1]?.section_heading
        return <Fragment key={question.id}>
          {showHeading && <h3 className="text-base font-semibold text-foreground">{question.section_heading}</h3>}
          <article className="question-card">
            <div className="question-card-top"><span className="question-number">Q{index + 1}</span><span className="question-type-label">{question.question_type}</span><span className={`difficulty-label difficulty-${question.difficulty.toLowerCase()}`}>{question.difficulty}</span><span className="question-marks">{question.marks} {Number(question.marks) === 1 ? 'mark' : 'marks'}</span></div>
            {editingId === question.id ? <QuestionEditForm question={{ ...question, section_heading: question.section_heading ?? '' }} onSave={changes => saveQuestion(question.id, changes)} onCancel={() => setEditingId(null)} /> : <p className="question-copy"><QuestionText text={question.question_text} /></p>}
            {options.length > 0 && <ol className="answer-options">{options.map((option, optionIndex) => <li key={`${option.label ?? ''}-${optionIndex}`}><strong>{option.label ?? String.fromCharCode(65 + optionIndex)}.</strong> <QuestionText text={option.text ?? ''} /></li>)}</ol>}
            <div className="question-answer"><strong>Suggested answer</strong><p>{question.correct_answer || 'Not supplied'}</p>{question.explanation && <p>{question.explanation}</p>}{question.marking_scheme && <p><strong>Marking:</strong> {question.marking_scheme}</p>}</div>
            <div className="question-meta"><span>{question.chapter || question.topic || 'Source aligned'}</span><span>Page {question.source_page ?? '—'}</span><span>{question.learning_objective || 'Learning objective unavailable'}</span></div>
            <div className="question-review-bar flex-wrap"><span className={`status-pill status-${question.approval_status}`}>{question.approval_status.replace('_', ' ')}</span>{editable && <>
              <div className="review-choice-group">{(['approved', 'rejected', 'pending'] as const).map(status => <button key={status} type="button" aria-pressed={decision === status} disabled={saving || editingId !== null} className={`review-choice ${decision === status ? `review-choice-${status === 'approved' ? 'approve' : status === 'rejected' ? 'reject' : 'pending'}` : ''}`} onClick={() => setDecisions(current => ({ ...current, [question.id]: status }))}>{status === 'approved' ? 'Approve' : status === 'rejected' ? 'Reject' : 'Keep pending'}</button>)}</div>
              {editingId !== question.id && <button className="secondary-button" type="button" disabled={saving || editingId !== null} onClick={() => setEditingId(question.id)} aria-label={`Edit question ${index + 1}`}>Edit question</button>}
              {question.approval_status === 'rejected' && decision === 'rejected' && <button type="button" className="review-choice review-choice-reject" onClick={() => void removeRejectedQuestion(question.id)} disabled={saving || editingId !== null} aria-label={`Remove rejected question ${index + 1}`}><Trash2 size={13} /> Remove</button>}
            </>}</div>
          </article>
        </Fragment>
      })}</div>}
    </section>
  </div>
}
