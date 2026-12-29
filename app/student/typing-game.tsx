'use client'

import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Check, Clock3, Keyboard, RotateCcw, Target } from 'lucide-react'

type Level = 'warm-up' | 'steady' | 'challenge'
type Phase = 'ready' | 'armed' | 'running' | 'finished'

type Passage = { label: string; text: string }
type TypingSample = { time: number; wpm: number; accuracy: number }

const passages: Record<Level, Passage[]> = {
  'warm-up': [
    { label: 'A steady start', text: 'Good practice starts with one calm breath. Keep your hands light, look ahead, and let each word arrive at a steady pace.' },
    { label: 'Small steps', text: 'A little practice each day can make a big difference. Read the whole line, relax your shoulders, and type one careful word at a time.' },
  ],
  steady: [
    { label: 'Look ahead', text: 'A clear sentence is easier to type when you keep your eyes on the next few words rather than the keys. Accuracy comes first; speed follows.' },
    { label: 'Curious minds', text: 'The best questions often begin with a small detail. Notice what changed, describe what you see, and make a guess you can test.' },
  ],
  challenge: [
    { label: 'A small discovery', text: 'Curiosity turns ordinary moments into small discoveries: notice how a shadow moves, why a paper plane glides, and what questions are still waiting to be asked.' },
    { label: 'The thoughtful reader', text: 'When a paragraph feels difficult, pause at the full stop, find the main idea, and connect it to something you already know. Careful reading and careful typing both improve with practice.' },
  ],
}

const levelLabels: Record<Level, string> = {
  'warm-up': 'Warm-up',
  steady: 'Steady pace',
  challenge: 'Challenge',
}

const durations = [30, 60, 90]

function formatTime(seconds: number) {
  const minutes = Math.floor(seconds / 60)
  const remainder = seconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`
}

export function TypingGame() {
  const [level, setLevel] = useState<Level>('warm-up')
  const [passageIndex, setPassageIndex] = useState(0)
  const [duration, setDuration] = useState(60)
  const [phase, setPhase] = useState<Phase>('ready')
  const [typed, setTyped] = useState('')
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [clockNow, setClockNow] = useState(0)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const resultRef = useRef<HTMLDivElement>(null)
  const focusResult = useRef(false)
  const typedValueRef = useRef('')
  const wpmSamples = useRef<TypingSample[]>([])
  const lastSampledAt = useRef(0)
  const rewardRequestSent = useRef(false)
  const [rewardNotice, setRewardNotice] = useState('')

  const passage = passages[level][passageIndex]
  const target = Array.from(passage.text)
  const entered = Array.from(typed)
  const correctCharacters = entered.reduce((total, character, index) => total + Number(character === target[index]), 0)
  const errors = entered.length - correctCharacters
  const accuracy = entered.length ? Math.round((correctCharacters / entered.length) * 100) : null
  const progress = (entered.length / target.length) * 100
  const elapsedMs = startedAt === null ? 0 : Math.max(0, clockNow - startedAt)
  const deadline = duration && startedAt !== null ? startedAt + duration * 1000 : null
  const secondsLeft = Math.max(0, Math.ceil(duration - elapsedMs / 1000))
  const wordsPerMinute = elapsedMs >= 1000 ? Math.round(correctCharacters / 5 / (elapsedMs / 60_000)) : null
  const passageComplete = typed === passage.text
  const canType = phase === 'armed' || phase === 'running'
  const missedIndex = entered.findIndex((character, index) => character !== target[index])
  const nextCharacter = target[entered.length]

  useEffect(() => {
    if (phase !== 'running') return

    const timer = window.setInterval(() => {
      const now = performance.now()
      if (deadline !== null && now >= deadline) {
        finishRound(deadline)
        return
      }
      setClockNow(now)
      if (now - lastSampledAt.current >= 900) {
        const currentText = Array.from(typedValueRef.current)
        const currentCorrect = currentText.reduce((total, character, index) => total + Number(character === target[index]), 0)
        const elapsed = Math.max(1, now - (startedAt ?? now))
        wpmSamples.current = [...wpmSamples.current, {
          time: now,
          wpm: Math.round(currentCorrect / 5 / (elapsed / 60_000)),
          accuracy: currentText.length ? Math.round(currentCorrect / currentText.length * 100) : 100,
        }].slice(-12)
        lastSampledAt.current = now
      }
    }, 250)

    return () => window.clearInterval(timer)
  }, [deadline, phase])

  useEffect(() => {
    if (phase === 'armed') inputRef.current?.focus()
    if (phase === 'finished' && focusResult.current) {
      resultRef.current?.focus()
      focusResult.current = false
    }
  }, [phase])

  function startRound() {
    resetRound('armed')
  }

  function resetRound(nextPhase: Phase = 'ready') {
    setPhase(nextPhase)
    setTyped('')
    typedValueRef.current = ''
    wpmSamples.current = []
    lastSampledAt.current = 0
    rewardRequestSent.current = false
    setRewardNotice('')
    setStartedAt(null)
    setClockNow(0)
  }

  function requestTypingReward(finalText: string, endedAt: number) {
    if (rewardRequestSent.current || startedAt === null) return
    const typedCharacters = Array.from(finalText)
    if (typedCharacters.length < 80) return
    const targetCharacters = Array.from(passage.text)
    const correctCount = typedCharacters.reduce((total, character, index) => total + Number(character === targetCharacters[index]), 0)
    const roundAccuracy = Math.round((correctCount / typedCharacters.length) * 100)
    const elapsedMs = Math.floor(endedAt - startedAt)
    if (roundAccuracy < 80 || elapsedMs < 15_000) return
    rewardRequestSent.current = true
    void fetch('/api/student/typing/reward', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ characterCount: typedCharacters.length, accuracy: roundAccuracy, elapsedMs }),
    }).then(async response => {
      if (!response.ok) return
      const result = await response.json().catch(() => null) as { awarded?: unknown } | null
      if (typeof result?.awarded !== 'boolean') return
      setRewardNotice(result.awarded ? 'You earned 2 stars and 2 XP for today’s typing practice.' : 'You’ve already collected today’s typing practice reward.')
    }).catch(() => undefined)
  }

  function finishRound(now: number, finalText = typedValueRef.current) {
    focusResult.current = true
    setClockNow(deadline === null ? now : Math.min(now, deadline))
    requestTypingReward(finalText, now)
    setPhase('finished')
  }

  function chooseLevel(value: Level) {
    setLevel(value)
    setPassageIndex(0)
    resetRound()
  }

  function chooseDuration(value: number) {
    setDuration(value)
    resetRound()
  }

  function nextPassage() {
    setPassageIndex(index => (index + 1) % passages[level].length)
    resetRound()
  }

  function updateTyped(value: string) {
    if (!canType) return
    const now = performance.now()
    if (deadline !== null && now >= deadline) {
      finishRound(now)
      return
    }

    const next = Array.from(value).slice(0, target.length).join('')
    typedValueRef.current = next
    if (phase === 'armed' && next) {
      setStartedAt(now)
      setPhase('running')
    }
    setClockNow(now)
    setTyped(next)
    if (next === passage.text) finishRound(now, next)
  }

  const samples = wpmSamples.current
  const peakWpm = Math.max(10, ...samples.map(sample => sample.wpm))
  const wpmPoints = samples.map((sample, index) => `${samples.length === 1 ? 60 : index * 120 / (samples.length - 1)},${32 - sample.wpm / peakWpm * 26}`).join(' ')
  const accuracyPoints = samples.map((sample, index) => `${samples.length === 1 ? 60 : index * 120 / (samples.length - 1)},${32 - sample.accuracy / 100 * 26}`).join(' ')
  const scoreCards = [
    { label: 'Speed', value: wordsPerMinute === null ? '—' : String(wordsPerMinute), suffix: wordsPerMinute === null ? '' : 'WPM' },
    { label: 'Accuracy', value: accuracy === null ? '—' : `${accuracy}%`, suffix: '' },
    { label: 'Correct characters', value: startedAt === null ? '—' : String(correctCharacters), suffix: '' },
    { label: 'Uncorrected errors', value: startedAt === null ? '—' : String(errors), suffix: '' },
  ]
  const coachTip = phase !== 'finished'
    ? 'Look one word ahead and keep a comfortable pace.'
    : missedIndex >= 0
      ? `On your next try, watch for ${target[missedIndex] === ' ' ? 'the space' : `“${target[missedIndex]}”`} at character ${missedIndex + 1}.`
      : passageComplete
        ? 'Try a new passage to practise a different set of words.'
        : 'Try an untimed round to finish the passage at your own pace.'

  return (
    <section className="typing-workspace" aria-label="Typing practice game">
      <div className="typing-game-card">
        <div className="typing-game-toolbar">
          <label className="typing-control" htmlFor="typing-level">
            <span>Practice level</span>
            <select id="typing-level" value={level} onChange={event => chooseLevel(event.target.value as Level)} disabled={phase === 'running'}>
              {Object.entries(levelLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
            </select>
          </label>
          <label className="typing-control" htmlFor="typing-duration">
            <span>Round length</span>
            <select id="typing-duration" value={duration} onChange={event => chooseDuration(Number(event.target.value))} disabled={phase === 'running'}>
              <option value={0}>Untimed</option>
              {durations.map(seconds => <option value={seconds} key={seconds}>{seconds} seconds</option>)}
            </select>
          </label>
        </div>

        <div className="typing-passage-heading">
          <div>
            <p className="typing-overline">{levelLabels[level]}</p>
            <h2>{passage.label}</h2>
          </div>
          <div className={`typing-timer${duration > 0 && secondsLeft <= 10 && phase === 'running' ? ' is-low' : ''}`} role="timer">
            <Clock3 size={18} aria-hidden="true" />
            <span aria-hidden="true">{duration ? formatTime(secondsLeft) : 'Untimed'}</span>
            <span className="sr-only">{duration ? `${secondsLeft} seconds remaining` : 'Untimed round'}</span>
          </div>
        </div>

        <div className="typing-progress">
          <div className="typing-progress-track" role="progressbar" aria-label="Characters entered" aria-valuenow={entered.length} aria-valuemax={target.length}>
            <span style={{ width: `${progress}%` }} />
          </div>
          <span aria-hidden="true">{entered.length} / {target.length}</span>
        </div>

        <div className="typing-passage">
          <p className="typing-passage-text font-mono" aria-hidden="true">
            {target.map((character, index) => {
              const typedCharacter = entered[index]
              const state = typedCharacter === undefined
                ? index === entered.length && canType ? 'current' : 'pending'
                : typedCharacter === character ? 'correct' : 'incorrect'
              return <span className={`typing-character is-${state}`} key={index}>{character}</span>
            })}
          </p>
          <span id="typing-passage-text" className="sr-only">{passage.text}</span>
        </div>

        <div className="typing-entry">
          <div className="typing-entry-heading">
            <label htmlFor="typing-input">Type the passage</label>
            {canType && nextCharacter !== undefined && <span aria-hidden="true">Next: <kbd className="font-mono">{nextCharacter === ' ' ? 'Space' : nextCharacter}</kbd></span>}
          </div>
          <textarea
            ref={inputRef}
            id="typing-input"
            className="typing-input font-mono"
            value={typed}
            onChange={event => updateTyped(event.target.value)}
            readOnly={!canType}
            maxLength={passage.text.length}
            rows={2}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            aria-describedby="typing-input-help typing-passage-text"
            placeholder={canType ? 'Start typing here…' : 'Choose Start practice when you’re ready.'}
          />
          <p className="typing-input-help" id="typing-input-help">
            {duration ? 'Your timer starts when you type the first character.' : 'No countdown. Focus on getting each character right.'} Correct mistakes with Backspace.
          </p>
        </div>

        {phase === 'finished' && (
          <div className="typing-result" ref={resultRef} tabIndex={-1} role="status">
            <Check size={18} aria-hidden="true" />
            <p><strong>{passageComplete ? 'Passage complete.' : duration && secondsLeft === 0 ? 'Time’s up.' : 'Round complete.'}</strong> {accuracy !== null ? `${accuracy}% accuracy. ` : ''}{coachTip}</p>
            {rewardNotice && <p className="typing-input-help">{rewardNotice}</p>}
          </div>
        )}

        <div className="typing-actions">
          {canType ? (
            <button className="portal-button" type="button" onClick={() => finishRound(performance.now())} disabled={phase === 'armed'}>
              <Check size={17} aria-hidden="true" /> Finish round
            </button>
          ) : (
            <button className="portal-button" type="button" onClick={startRound}>
              <Keyboard size={17} aria-hidden="true" /> {phase === 'finished' ? 'Try this passage again' : 'Start practice'}
            </button>
          )}
          <button className="portal-button portal-button-secondary" type="button" onClick={nextPassage} disabled={phase === 'running'}>
            New passage <ArrowRight size={16} aria-hidden="true" />
          </button>
          {canType && <button className="typing-reset" type="button" onClick={() => resetRound()}><RotateCcw size={15} aria-hidden="true" /> Reset round</button>}
        </div>
      </div>

      <aside className="typing-score-panel" aria-label="Round score">
        <div className="typing-score-heading">
          <span className="typing-score-icon"><Target size={19} aria-hidden="true" /></span>
          <div><h2>Round score</h2><p>Just for this practice round</p></div>
        </div>
        <dl className="typing-score-grid">
          {scoreCards.map(({ label, value, suffix }) => (
            <div className="typing-score-item" key={label}>
              <dt>{label}</dt>
              <dd>{value}{suffix && <small> {suffix}</small>}</dd>
            </div>
          ))}
        </dl>
        <figure className="typing-sparkline" aria-label="Live typing pace and accuracy">
          <figcaption><span>Live pace</span><span>{wordsPerMinute ?? 0} WPM · {accuracy ?? 100}% accuracy</span></figcaption>
          <svg viewBox="0 0 120 36" preserveAspectRatio="none" aria-hidden="true">
            <polyline className="typing-sparkline-wpm" points={wpmPoints} />
            <polyline className="typing-sparkline-accuracy" points={accuracyPoints} />
          </svg>
        </figure>
        <p className="typing-score-note">Scores use the text currently in the box. Five correct characters count as one word for WPM.</p>
        {phase !== 'finished' && <div className="typing-coach-note"><strong>Try this:</strong> {coachTip}</div>}
      </aside>
    </section>
  )
}
