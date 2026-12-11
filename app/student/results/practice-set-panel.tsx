'use client'

import { useState } from 'react'
import { ArrowRight, CheckCircle2, LoaderCircle, RefreshCw, Sparkles } from 'lucide-react'

type PracticeQuestion = { id: string; topic: string; prompt: string; options: string[] }
type PracticeAnswer = { questionId: string; answer: string; isCorrect: boolean }
type PracticeSet = {
  id: string
  questions: PracticeQuestion[]
  answers: PracticeAnswer[]
  score: number | null
  total: number
  completedAt: string | null
  solutions?: Array<{ id: string; correctAnswer: string; explanation: string }>
}

export function PracticeSetPanel({ attemptId, initialSet }: { attemptId: string; initialSet: PracticeSet | null }) {
  const [practice, setPractice] = useState<PracticeSet | null>(initialSet)
  const [answers, setAnswers] = useState<Record<string, string>>(() => Object.fromEntries((initialSet?.answers ?? []).map(item => [item.questionId, item.answer])))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function startPractice() {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const response = await fetch('/api/student/practice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ attemptId }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload.error ?? 'Practice could not be started.')
      setPractice(payload.practiceSet)
      setAnswers(Object.fromEntries((payload.practiceSet.answers ?? []).map((item: PracticeAnswer) => [item.questionId, item.answer])))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Practice could not be started.')
    } finally {
      setBusy(false)
    }
  }

  async function submitPractice(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!practice) return
    if (practice.questions.some(question => !answers[question.id])) {
      setError('Choose an answer for each question before checking your practice.')
      return
    }
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const response = await fetch('/api/student/practice', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ practiceSetId: practice.id, answers: practice.questions.map(question => ({ questionId: question.id, answer: answers[question.id] })) }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload.error ?? 'Your answers could not be checked.')
      setPractice(payload.practiceSet)
      setNotice('Practice saved. Review the explanations and try another set when you are ready.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Your answers could not be checked.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="student-practice-panel" aria-labelledby={`practice-${attemptId}`}>
      <div className="student-practice-heading">
        <div>
          <span className="portal-eyebrow">PRACTISE WHAT YOU MISSED</span>
          <h3 id={`practice-${attemptId}`}>A fresh chance to try</h3>
          <p>New questions focus on the skills your teacher flagged for review.</p>
        </div>
        {!practice || practice.completedAt ? (
          <button className="portal-button" type="button" onClick={() => void startPractice()} disabled={busy}>
            {busy ? <LoaderCircle size={15} className="spin" /> : practice ? <RefreshCw size={15} /> : <Sparkles size={15} />}
            {busy ? 'Preparing…' : practice ? 'Try another set' : 'Create practice set'}
          </button>
        ) : null}
      </div>

      {practice && !practice.completedAt && (
        <form className="practice-questions" onSubmit={submitPractice}>
          {practice.questions.map((question, index) => (
            <fieldset className="practice-question" key={question.id}>
              <legend><span>{question.topic}</span><strong>Question {index + 1}</strong></legend>
              <p>{question.prompt}</p>
              <div className="practice-options">
                {question.options.map((option, optionIndex) => (
                  <label key={`${question.id}-${optionIndex}`} className={answers[question.id] === option ? 'is-selected' : ''}>
                    <input type="radio" name={question.id} value={option} checked={answers[question.id] === option} onChange={() => setAnswers(current => ({ ...current, [question.id]: option }))} />
                    <span>{option}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          <button className="portal-button" type="submit" disabled={busy}>
            {busy ? <LoaderCircle size={15} className="spin" /> : <CheckCircle2 size={15} />}
            {busy ? 'Checking answers…' : 'Check my answers'}
          </button>
        </form>
      )}

      {practice?.completedAt && (
        <div className="practice-complete">
          <div className="practice-score"><strong>{practice.score ?? 0} / {practice.total}</strong><span>Practice score</span></div>
          <ol className="practice-solutions">
            {practice.questions.map((question, index) => {
              const answer = practice.answers.find(item => item.questionId === question.id)
              const solution = practice.solutions?.find(item => item.id === question.id)
              return <li key={question.id} className={answer?.isCorrect ? 'is-correct' : 'needs-review'}>
                <div><strong>Question {index + 1} · {question.topic}</strong><span>{answer?.isCorrect ? 'Correct' : 'Review this one'}</span></div>
                <p>{question.prompt}</p>
                <small>Your answer: {answer?.answer || '—'} · Correct answer: {solution?.correctAnswer || '—'}</small>
                <p>{solution?.explanation}</p>
              </li>
            })}
          </ol>
        </div>
      )}
      {error && <p className="portal-form-error" role="alert">{error}</p>}
      {notice && <p className="portal-done" role="status"><CheckCircle2 size={15} />{notice}<ArrowRight size={14} /></p>}
    </section>
  )
}
