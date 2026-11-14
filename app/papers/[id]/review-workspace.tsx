'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AlertCircle, Check, CircleHelp, LoaderCircle, Save, Sparkles } from 'lucide-react'

type Paper = { id: string; title: string; board: string; class_level: number; subject: string; exam_type: string; total_marks: number; duration_minutes: number; status: string; question_count: number }
type Textbook = { id: string; title: string; page_count: number; status: string }
type Question = { id: string; question_text: string; question_type: string; options: unknown; correct_answer: string | null; explanation: string | null; marking_scheme: string | null; marks: number; difficulty: string; chapter: string | null; topic: string | null; source_page: number | null; learning_objective: string | null; approval_status: string; verification_status: string }
const types = ['MCQ', 'Short answer', 'Long answer', 'True/False', 'Fill in the blank', 'Assertion-Reason', 'Match the following', 'Case-based']

export function PaperReviewWorkspace({ paper, textbooks, initialQuestions }: { paper: Paper; textbooks: Textbook[]; initialQuestions: Question[] }) {
  const router = useRouter()
  const [textbookId, setTextbookId] = useState(textbooks[0]?.id ?? '')
  const [questionCount, setQuestionCount] = useState(10)
  const [difficulty, setDifficulty] = useState({ easy: 30, moderate: 50, difficult: 20 })
  const [selectedTypes, setSelectedTypes] = useState<string[]>(['MCQ', 'Short answer'])
  const [questions, setQuestions] = useState(initialQuestions)
  const [decisions, setDecisions] = useState<Record<string, 'approved' | 'rejected' | 'pending'>>({})
  const [generating, setGenerating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [isError, setIsError] = useState(false)

  useEffect(() => {
    setQuestions(initialQuestions)
    setDecisions(Object.fromEntries(initialQuestions.map(question => [question.id, question.approval_status as 'approved' | 'rejected' | 'pending'])))
    if (!textbookId && textbooks[0]) setTextbookId(textbooks[0].id)
  }, [initialQuestions, textbooks, textbookId])

  async function generate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setGenerating(true)
    setMessage('')
    setIsError(false)
    try {
      const response = await fetch('/api/ai/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paperId: paper.id, textbookId, questionCount, questionTypes: selectedTypes, difficulty }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Question generation failed.')
      setMessage(`${result.questions.length} questions generated. ${result.quality.flaggedCount} flagged for extra review. Every item remains unapproved.`)
      router.refresh()
    } catch (error) {
      setIsError(true)
      setMessage(error instanceof Error ? error.message : 'Question generation failed.')
    } finally {
      setGenerating(false)
    }
  }

  async function saveReview() {
    const pendingDecisions = questions.filter(question => decisions[question.id] && question.approval_status !== decisions[question.id]).map(question => ({ id: question.id, status: decisions[question.id] }))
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
      setMessage(`${result.saved} review decisions saved. Paper status: ${result.paperStatus}.`)
      router.refresh()
    } catch (error) {
      setIsError(true)
      setMessage(error instanceof Error ? error.message : 'Review decisions could not be saved.')
    } finally {
      setSaving(false)
    }
  }

  function toggleType(type: string) {
    setSelectedTypes(current => current.includes(type) ? current.filter(item => item !== type) : [...current, type])
  }

  return <div className="review-layout">
    <section className="blueprint-card"><div className="blueprint-title"><span className="blueprint-icon"><Sparkles size={17} /></span><div><h2>Question blueprint</h2><p>Ground questions in an extracted textbook chapter.</p></div></div>
      {!textbooks.length ? <div className="blueprint-empty"><AlertCircle size={16} /><span>No parsed source material yet. Upload a textbook in your library, then extract its pages before generating questions.</span></div> : <form className="blueprint-form" onSubmit={generate}>
        <label className="form-field">Source textbook<select value={textbookId} onChange={event => setTextbookId(event.target.value)} required>{textbooks.map(textbook => <option value={textbook.id} key={textbook.id}>{textbook.title} · {textbook.page_count} pages</option>)}</select></label>
        <label className="form-field">Question count<input type="number" value={questionCount} min={1} max={30} onChange={event => setQuestionCount(Number(event.target.value))} /></label>
        <div className="form-field blueprint-wide"><span>Question formats</span><div className="type-chips">{types.map(type => <label className={`type-chip ${selectedTypes.includes(type) ? 'type-chip-selected' : ''}`} key={type}><input type="checkbox" checked={selectedTypes.includes(type)} onChange={() => toggleType(type)} />{type}</label>)}</div></div>
        <div className="form-field blueprint-wide"><span>Difficulty mix <small>Must total 100%</small></span><div className="difficulty-grid">{(['easy', 'moderate', 'difficult'] as const).map(level => <label key={level} className="difficulty-input"><span>{level}</span><div><input type="number" min={0} max={100} value={difficulty[level]} onChange={event => setDifficulty(current => ({ ...current, [level]: Number(event.target.value) }))} /><span>%</span></div></label>)}</div><span className={`difficulty-total ${difficulty.easy + difficulty.moderate + difficulty.difficult === 100 ? '' : 'invalid-total'}`}>Total: {difficulty.easy + difficulty.moderate + difficulty.difficult}%</span></div>
        <div className="blueprint-note"><CircleHelp size={15} /><span>Generated questions cite extracted source pages. AI quality checks are a second pass, not a substitute for your review.</span></div>
        {message && <p className={isError ? 'form-error' : 'inline-success'} role={isError ? 'alert' : 'status'}>{message}</p>}
        <button className="primary-button generate-button" type="submit" disabled={generating || !textbookId || selectedTypes.length === 0 || difficulty.easy + difficulty.moderate + difficulty.difficult !== 100}>{generating ? <><LoaderCircle size={15} className="spin" /> Analyzing source and drafting…</> : <><Sparkles size={15} /> Generate questions for review</>}</button>
      </form>}
    </section>
    <section className="generated-section"><div className="generated-heading"><div><h2>Review questions</h2><p>{questions.length} generated · {questions.filter(question => question.approval_status === 'approved').length} approved · {questions.filter(question => question.approval_status === 'pending').length} awaiting review</p></div>{questions.length > 0 && <button className="primary-button" onClick={saveReview} disabled={saving}>{saving ? <LoaderCircle size={14} className="spin" /> : <Save size={14} />}{saving ? 'Saving…' : 'Save decisions'}</button>}</div>
      {message && <p className={`review-message ${isError ? 'form-error' : 'inline-success'}`} role={isError ? 'alert' : 'status'}>{message}</p>}
      {!questions.length ? <div className="questions-empty"><span><CircleHelp size={18} /></span><strong>Your questions will appear here</strong><p>Choose a parsed textbook source, set the blueprint and generate a draft to review.</p></div> : <div className="question-list">{questions.map((question, index) => {
        const options = Array.isArray(question.options) ? question.options as Array<{ label?: string; text?: string }> : []
        const decision = decisions[question.id] ?? (question.approval_status === 'rejected' ? 'rejected' : 'approved')
        return <article className="question-card" key={question.id}><div className="question-card-top"><span className="question-number">Q{index + 1}</span><span className="question-type-label">{question.question_type}</span><span className={`difficulty-label difficulty-${question.difficulty.toLowerCase()}`}>{question.difficulty}</span><span className="question-marks">{question.marks} {question.marks === 1 ? 'mark' : 'marks'}</span></div><p className="question-copy">{question.question_text}</p>{options.length > 0 && <ol className="answer-options">{options.map((option, optionIndex) => <li key={`${option.label ?? ''}-${optionIndex}`}><strong>{option.label ?? String.fromCharCode(65 + optionIndex)}.</strong> {option.text ?? ''}</li>)}</ol>}<div className="question-answer"><strong>Suggested answer</strong><p>{question.correct_answer || 'Not supplied'}</p>{question.explanation && <p>{question.explanation}</p>}{question.marking_scheme && <p><strong>Marking:</strong> {question.marking_scheme}</p>}</div><div className="question-meta"><span>{question.chapter || question.topic || 'Source aligned'}</span><span>Page {question.source_page ?? '—'}</span><span>{question.learning_objective || 'Learning objective unavailable'}</span></div><div className="question-review-bar"><span className={`status-pill status-${question.approval_status}`}>{question.approval_status.replace('_', ' ')}</span><div className="review-choice-group"><button type="button" className={`review-choice ${decision === 'approved' ? 'review-choice-approve' : ''}`} onClick={() => setDecisions(current => ({ ...current, [question.id]: 'approved' }))}><Check size={13} /> Approve</button><button type="button" className={`review-choice ${decision === 'rejected' ? 'review-choice-reject' : ''}`} onClick={() => setDecisions(current => ({ ...current, [question.id]: 'rejected' }))}>Reject</button><button type="button" className={`review-choice ${decision === 'pending' ? 'review-choice-pending' : ''}`} onClick={() => setDecisions(current => ({ ...current, [question.id]: 'pending' }))}>Keep pending</button></div></div></article>
      })}</div>}
    </section>
  </div>
}
