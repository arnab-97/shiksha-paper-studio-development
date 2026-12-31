'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, ArrowRight, Check, LoaderCircle, Send, Sparkles, Star, X } from 'lucide-react'
import { StrictExamGuard, type GuardEvent } from '@/components/strict-exam-guard'
import { NextDayPreview } from './next-day-preview'
import { AnimatedNumber, celebrateStudentReward } from '../reward-celebration'
import type { SprintNextPreview, SprintResult, SprintRewardSummary, SprintView } from './sprint-types'

const LETTERS = ['A', 'B', 'C', 'D']
type RewardRecovery = { rewards: SprintRewardSummary; recoveredAttempts: number }

function hasEarnedRewards(rewards: SprintRewardSummary) {
  return rewards.xpAwarded > 0 || rewards.starsAwarded > 0 || rewards.newBadges.length > 0
}

export function SprintRunner({ view }: { view: SprintView }) {
  const router = useRouter()
  const questions = view.questions
  const total = questions.length
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<Record<string, number>>({})
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [result, setResult] = useState<SprintResult | null>(view.result)
  const [nextPreview, setNextPreview] = useState<SprintNextPreview | null>(view.nextPreview)
  const [rewards, setRewards] = useState<SprintRewardSummary | null>(null)
  const [rewardStatus, setRewardStatus] = useState<'idle' | 'checking' | 'recovered' | 'pending' | 'already'>(view.attempt.submitted ? 'checking' : 'idle')
  const rewardRecoveryRef = useRef<Promise<RewardRecovery> | null>(null)
  const submittedRef = useRef(view.attempt.submitted)
  const eventsRef = useRef<GuardEvent[]>([])
  const submitted = Boolean(result)

  const answeredCount = useMemo(() => questions.filter(question => answers[question.id] !== undefined).length, [answers, questions])
  const question = questions[index]
  const progressPercent = total ? Math.round(((index + 1) / total) * 100) : 0

  const onGuardEvent = useCallback((event: GuardEvent) => {
    if (eventsRef.current.length < 40) eventsRef.current.push(event)
    void fetch('/api/student/daily-sprint', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, keepalive: true,
      body: JSON.stringify({ action: 'integrity', setId: view.set.id, kind: event.kind, detail: event.detail }),
    }).catch(() => undefined)
  }, [view.set.id])

  const recoverPendingRewards = useCallback((force = false) => {
    if (!force && rewardRecoveryRef.current) return rewardRecoveryRef.current
    const request = fetch('/api/student/daily-sprint', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store',
      body: JSON.stringify({ action: 'recover-rewards' }),
    }).then(async response => {
      const payload = await response.json().catch(() => null)
      if (!response.ok || !payload?.rewards) throw new Error(payload?.error || 'Saved rewards could not be recovered.')
      return payload as RewardRecovery
    })
    rewardRecoveryRef.current = request
    void request.then(() => {
      if (rewardRecoveryRef.current === request) rewardRecoveryRef.current = null
    }, () => {
      if (rewardRecoveryRef.current === request) rewardRecoveryRef.current = null
    })
    return request
  }, [])

  useEffect(() => {
    let active = true
    void recoverPendingRewards().then(({ rewards: recovered }) => {
      if (!active) return
      if (hasEarnedRewards(recovered)) {
        if (view.attempt.submitted) {
          setRewards(recovered)
          setRewardStatus('recovered')
        }
        celebrateStudentReward({ title: 'Sprint rewards synced', detail: recovered.newBadges.map(badge => badge.name).join(' · ') || undefined, xpEarned: recovered.xpAwarded, starsEarned: recovered.starsAwarded })
      } else if (view.attempt.submitted) {
        setRewardStatus('already')
      }
    }).catch(() => {
      if (active && view.attempt.submitted) setRewardStatus('pending')
    })
    return () => { active = false }
  }, [recoverPendingRewards, view.attempt.submitted])

  function choose(questionId: string, option: number) {
    if (submitted || submitting) return
    setAnswers(previous => ({ ...previous, [questionId]: option }))
  }

  async function doSubmit() {
    if (submittedRef.current || submitting) return
    submittedRef.current = true
    setSubmitting(true)
    setError('')
    try {
      const response = await fetch('/api/student/daily-sprint', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ setId: view.set.id, answers, integrityEvents: eventsRef.current }),
      })
      const payload = await response.json().catch(() => null)
      if (!response.ok || !payload?.result) throw new Error(payload?.error || 'Your sprint could not be submitted. Please try again.')
      setResult(payload.result as SprintResult)
      setNextPreview((payload.next as SprintNextPreview) ?? null)
      const earned = (payload.rewards as SprintRewardSummary) ?? null
      setRewards(payload.alreadySubmitted || payload.rewardPending ? null : earned)
      setRewardStatus(payload.alreadySubmitted || payload.rewardPending ? 'checking' : 'idle')
      if (!payload.alreadySubmitted && earned && hasEarnedRewards(earned)) celebrateStudentReward({
        title: earned.newBadges.length ? 'Badge earned' : earned.levelUp ? 'Level up' : 'Daily Sprint complete',
        detail: earned.newBadges.map(badge => badge.name).join(' · ') || undefined,
        xpEarned: earned.xpAwarded,
        starsEarned: earned.starsAwarded,
        intensity: payload.result.score >= 80 ? 'high' : 'gentle',
      })
      if (payload.alreadySubmitted || payload.rewardPending) {
        try {
          const recovered = await recoverPendingRewards(true)
          if (hasEarnedRewards(recovered.rewards)) {
            setRewards(recovered.rewards)
            setRewardStatus('recovered')
            celebrateStudentReward({ title: 'Sprint rewards synced', detail: recovered.rewards.newBadges.map(badge => badge.name).join(' · ') || undefined, xpEarned: recovered.rewards.xpAwarded, starsEarned: recovered.rewards.starsAwarded })
          } else {
            setRewardStatus('already')
          }
        } catch {
          setRewardStatus('pending')
        }
      }
      setConfirming(false)
      router.refresh()
    } catch (cause) {
      submittedRef.current = false
      setError(cause instanceof Error ? cause.message : 'Your sprint could not be submitted. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  useEffect(() => {
    if (submitted) return
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return
      const target = event.target
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return
      const key = event.key.toLowerCase()
      if (!question) return
      const letterIndex = LETTERS.findIndex(letter => letter.toLowerCase() === key)
      const numberIndex = /^[1-4]$/.test(key) ? Number(key) - 1 : -1
      const choice = letterIndex >= 0 ? letterIndex : numberIndex
      if (choice >= 0 && choice < question.options.length) { event.preventDefault(); choose(question.id, choice); return }
      if (key === 'arrowright') { event.preventDefault(); setIndex(current => Math.min(total - 1, current + 1)) }
      if (key === 'arrowleft') { event.preventDefault(); setIndex(current => Math.max(0, current - 1)) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [question, submitted, total])

  if (submitted && result) {
    const headline = result.correctCount === result.total
      ? 'Clean 10! Every answer is correct.'
      : result.correctCount >= 8 ? 'Sharp work today.' : result.correctCount >= 5 ? 'Solid effort. Review and keep building.' : 'Good practice. Review the answers and try again tomorrow.'
    return <div className="sprint-result">
      <section className="sprint-result-card" aria-labelledby="sprint-result-heading">
        <p className="sprint-card-kicker">Daily Sprint complete · {view.set.subject}</p>
        <h1 id="sprint-result-heading">{headline}</h1>
        <div className="sprint-score-row">
          <div className="sprint-score-ring" style={{ '--sprint-score': `${result.score * 3.6}deg` } as CSSProperties}>
            <span><strong>{result.score}%</strong><small>{result.correctCount} / {result.total} correct</small></span>
          </div>
          <div className="sprint-reward-panel">
            <h2>Today&apos;s rewards</h2>
            {rewards ? <ul>
              <li><Sparkles size={17} aria-hidden="true" /> <strong className="sprint-reward-earned">+<AnimatedNumber value={rewards.xpAwarded} animateFrom={0} /> XP</strong></li>
              <li><Star size={17} aria-hidden="true" /> <strong className="sprint-reward-earned">+<AnimatedNumber value={rewards.starsAwarded} animateFrom={0} /> stars</strong></li>
              {rewards.newBadges.map(badge => <li key={badge.id}><Check size={17} aria-hidden="true" /> <strong>New badge: {badge.name}</strong></li>)}
              {rewards.newBadges.length ? <p className="sprint-reward-note">Badges are now on your profile shelf.</p> : null}
            </ul> : <p className="sprint-reward-meta" role="status">{rewardStatus === 'checking' ? 'Checking saved rewards…' : rewardStatus === 'pending' ? 'Reward sync is pending. Reopen your Daily Sprint to try again.' : 'These rewards were already added to your profile.'}</p>}
            {rewards && <p className="sprint-reward-meta">XP and stars are saved to My profile.</p>}
          </div>
        </div>
        {nextPreview && <NextDayPreview preview={nextPreview} />}
        <div className="sprint-result-actions">
          <Link className="portal-button" href="/student/assessments">Back to Study Desk</Link>
          <Link className="portal-button portal-button-secondary" href="/student/profile">See my rewards</Link>
        </div>
      </section>
      <section className="sprint-review" aria-labelledby="sprint-review-heading">
        <h2 id="sprint-review-heading">Answer review</h2>
        <ol>
          {result.breakdown.map(item => <li key={item.id} className={`sprint-review-item ${item.correct ? 'sprint-review-correct' : 'sprint-review-wrong'}`}>
            <div className="sprint-review-head">
              <span>Question {item.index + 1}</span>
              <span className="sprint-review-verdict">{item.correct ? <Check size={15} aria-hidden="true" /> : <X size={15} aria-hidden="true" />}{item.correct ? 'Correct' : item.chosen === null ? 'Not answered' : 'Incorrect'}</span>
            </div>
            <p className="sprint-review-prompt">{item.prompt}</p>
            <ul className="sprint-review-options">
              {item.options.map((option, optionIndex) => {
                const isAnswer = optionIndex === item.answer
                const isChosen = optionIndex === item.chosen
                return <li key={optionIndex} className={`${isAnswer ? 'is-answer' : ''}${isChosen ? ' is-chosen' : ''}`}>
                  <span className="sprint-option-letter" aria-hidden="true">{LETTERS[optionIndex]}</span>
                  <span>{option}</span>
                  {isAnswer && <em>Correct answer</em>}
                  {isChosen && !isAnswer && <em>Your answer</em>}
                </li>
              })}
            </ul>
            {item.explanation && <p className="sprint-review-explain"><strong>Why:</strong> {item.explanation}</p>}
          </li>)}
        </ol>
      </section>
    </div>
  }

  if (!question) return <p role="alert" className="form-error">Today&apos;s Daily Sprint has no questions. Please try again later.</p>

  function goToFirstUnanswered() {
    const next = questions.findIndex(item => answers[item.id] === undefined)
    if (next >= 0) setIndex(next)
    setConfirming(false)
  }

  return <div className="sprint-runner">
    <StrictExamGuard active={!submitted && !submitting} mode="sprint" onEvent={onGuardEvent} />
    <div className="sprint-progress">
      <div className="sprint-progress-label">
        <span>Question <strong>{index + 1}</strong> / {total}</span>
        <span>{answeredCount} of {total} answered</span>
      </div>
      <div className="sprint-progress-track" role="progressbar" aria-label="Sprint progress" aria-valuemin={1} aria-valuemax={total} aria-valuenow={index + 1}>
        <span style={{ width: `${progressPercent}%` }} />
      </div>
      <div className="sprint-pips" role="group" aria-label="Jump to a question">
        {questions.map((item, itemIndex) => <button key={item.id} type="button" className={`sprint-pip${itemIndex === index ? ' sprint-pip-current' : ''}${answers[item.id] !== undefined ? ' sprint-pip-done' : ''}`} onClick={() => setIndex(itemIndex)} aria-label={`Question ${itemIndex + 1}${answers[item.id] !== undefined ? ', answered' : ''}`} aria-current={itemIndex === index ? 'step' : undefined}>{itemIndex + 1}</button>)}
      </div>
    </div>
    <section className="sprint-card" aria-labelledby="sprint-question-heading">
      <p className="sprint-card-kicker">{view.set.subject} · {view.set.topic}</p>
      <h2 id="sprint-question-heading"><span className="sprint-qnum">Q{index + 1}.</span> {question.prompt}</h2>
      <div className="sprint-options" role="radiogroup" aria-labelledby="sprint-question-heading">
        {question.options.map((option, optionIndex) => {
          const selected = answers[question.id] === optionIndex
          return <button key={optionIndex} type="button" role="radio" aria-checked={selected} className={`sprint-option${selected ? ' sprint-option-selected' : ''}`} onClick={() => choose(question.id, optionIndex)}>
            <span className="sprint-option-letter" aria-hidden="true">{LETTERS[optionIndex]}</span>
            <span className="sprint-option-text">{option}</span>
            {selected && <Check size={18} aria-hidden="true" />}
          </button>
        })}
      </div>
      <p className="sprint-keyhint">Tip: press A–D or 1–4 to choose an answer. Use the arrow keys to move between questions.</p>
    </section>
    {error && <p className="form-error" role="alert">{error}</p>}
    {confirming && <div className="sprint-confirm" role="alertdialog" aria-labelledby="sprint-confirm-title">
      <div>
        <strong id="sprint-confirm-title">{total - answeredCount} {total - answeredCount === 1 ? 'question is' : 'questions are'} unanswered.</strong>
        <p>You can go back and finish before submitting, or submit now.</p>
      </div>
      <div className="sprint-confirm-actions">
        <button type="button" className="portal-button portal-button-secondary" onClick={goToFirstUnanswered}>Go to first unanswered</button>
        <button type="button" className="portal-button portal-button-secondary" onClick={() => setConfirming(false)}>Keep working</button>
        <button type="button" className="portal-button" disabled={submitting} onClick={() => void doSubmit()}>Submit anyway</button>
      </div>
    </div>}
    <div className="sprint-nav">
      <button type="button" className="portal-button portal-button-secondary" onClick={() => setIndex(current => Math.max(0, current - 1))} disabled={index === 0}><ArrowLeft size={16} aria-hidden="true" /> Previous</button>
      {index < total - 1
        ? <button type="button" className="portal-button" onClick={() => setIndex(current => Math.min(total - 1, current + 1))}>Next question <ArrowRight size={16} aria-hidden="true" /></button>
        : <button type="button" className="portal-button sprint-submit" disabled={submitting} onClick={() => { if (answeredCount < total) setConfirming(true); else void doSubmit() }}>
          {submitting ? <><LoaderCircle className="spin" size={16} aria-hidden="true" /> Submitting…</> : <>Submit sprint <Send size={15} aria-hidden="true" /></>}
        </button>}
    </div>
  </div>
}
