'use client'

import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Check, Clock3, Keyboard, RotateCcw, Target } from 'lucide-react'

type Level = 'warm-up' | 'steady' | 'challenge'
type Phase = 'ready' | 'running' | 'finished'

type Passage = { label: string; text: string }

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
  const [secondsLeft, setSecondsLeft] = useState(60)
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [endedAt, setEndedAt] = useState<number | null>(null)
  const [clockNow, setClockNow] = useState(0)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  const passage = passages[level][passageIndex]
  const target = Array.from(passage.text)
  const entered = Array.from(typed)
  const correctCharacters = entered.reduce((total, character, index) => total + Number(character === target[index]), 0)
  const errors = entered.length - correctCharacters
  const accuracy = entered.length ? Math.round((correctCharacters / entered.length) * 100) : null
  const progress = Math.min(100, Math.round((entered.length / target.length) * 100))
  const elapsedMs = startedAt === null
    ? 0
    : Math.max(0, (endedAt ?? (phase === 'running' ? clockNow : startedAt)) - startedAt)
  const wordsPerMinute = elapsedMs > 0 ? Math.round(correctCharacters / 5 / (elapsedMs / 60_000)) : 0
  const passageComplete = typed === passage.text

  useEffect(() => {
    if (phase !== 'running' || startedAt === null) return

    const timer = window.setInterval(() => {
      const now = Date.now()
      const nextSeconds = Math.max(0, Math.ceil((duration * 1000 - (now - startedAt)) / 1000))
      setClockNow(now)
      setSecondsLeft(nextSeconds)
      if (nextSeconds === 0) {
        setEndedAt(now)
        setPhase('finished')
      }
    }, 200)

    return () => window.clearInterval(timer)
  }, [duration, phase, startedAt])

  useEffect(() => {
    if (phase === 'running') inputRef.current?.focus()
  }, [phase])

  function startRound() {
    const now = Date.now()
    setTyped('')
    setSecondsLeft(duration)
    setStartedAt(now)
    setEndedAt(null)
    setClockNow(now)
    setPhase('running')
  }

  function resetRound(nextDuration = duration) {
    setPhase('ready')
    setTyped('')
    setStartedAt(null)
    setEndedAt(null)
    setSecondsLeft(nextDuration)
    setClockNow(0)
  }

  function chooseLevel(value: Level) {
    setLevel(value)
    setPassageIndex(0)
    resetRound()
  }

  function chooseDuration(value: number) {
    setDuration(value)
    resetRound(value)
  }

  function nextPassage() {
    setPassageIndex(index => (index + 1) % passages[level].length)
    resetRound()
  }

  function updateTyped(value: string) {
    if (phase !== 'running') return
    const next = Array.from(value).slice(0, target.length).join('')
    setTyped(next)
    if (next === passage.text) {
      const now = Date.now()
      setEndedAt(now)
      setClockNow(now)
      setPhase('finished')
    }
  }

  const scoreCards = [
    { label: 'Speed', value: phase === 'ready' ? '—' : String(wordsPerMinute), suffix: phase === 'ready' ? '' : 'WPM' },
    { label: 'Accuracy', value: phase === 'ready' || accuracy === null ? '—' : `${accuracy}%`, suffix: '' },
    { label: 'Correct characters', value: phase === 'ready' ? '—' : String(correctCharacters), suffix: '' },
    { label: 'Mistakes', value: phase === 'ready' ? '—' : String(errors), suffix: '' },
  ]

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
              {durations.map(seconds => <option value={seconds} key={seconds}>{seconds} seconds</option>)}
            </select>
          </label>
        </div>

        <div className="typing-passage-heading">
          <div>
            <p className="typing-overline">{levelLabels[level]}</p>
            <h2>{passage.label}</h2>
          </div>
          <div className={`typing-timer${secondsLeft <= 10 && phase === 'running' ? ' is-low' : ''}`} aria-label={`${formatTime(secondsLeft)} remaining`}>
            <Clock3 size={18} aria-hidden="true" />
            <span aria-hidden="true">{formatTime(secondsLeft)}</span>
            <span className="sr-only">{secondsLeft} seconds remaining</span>
          </div>
        </div>

        <div className="typing-progress" aria-label="Passage progress">
          <div className="typing-progress-track"><span style={{ width: `${progress}%` }} /></div>
          <span>{progress}%</span>
        </div>

        <div className="typing-passage" aria-label="Passage to type">
          <p className="typing-passage-text font-mono" aria-hidden="true">
            {target.map((character, index) => {
              const typedCharacter = entered[index]
              const state = typedCharacter === undefined
                ? index === entered.length && phase === 'running' ? 'current' : 'pending'
                : typedCharacter === character ? 'correct' : 'incorrect'
              return <span className={`typing-character is-${state}`} key={`${index}-${character}`}>{character === ' ' ? '\u00a0' : character}</span>
            })}
          </p>
          <span className="sr-only">{passage.text}</span>
        </div>

        <label className="sr-only" htmlFor="typing-input">Type the passage shown above</label>
        <textarea
          ref={inputRef}
          id="typing-input"
          className="typing-input font-mono"
          value={typed}
          onChange={event => updateTyped(event.target.value)}
          readOnly={phase !== 'running'}
          maxLength={passage.text.length}
          rows={4}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          aria-describedby="typing-input-help"
          placeholder={phase === 'running' ? 'Start typing here…' : 'Press “Start practice” when you’re ready.'}
        />
        <p className="typing-input-help" id="typing-input-help">The timer begins when you start. You can correct mistakes with Backspace; only the final text counts.</p>

        {phase === 'finished' && (
          <div className="typing-result" role="status">
            <Check size={18} aria-hidden="true" />
            <p>{passageComplete ? 'Passage complete. Nice steady work.' : 'Round complete. Take a breath, then try again.'}</p>
          </div>
        )}

        <div className="typing-actions">
          {phase === 'running' ? (
            <button className="portal-button" type="button" onClick={() => { const now = Date.now(); setEndedAt(now); setClockNow(now); setPhase('finished') }}>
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
          {phase === 'finished' && <button className="typing-reset" type="button" onClick={() => resetRound()}><RotateCcw size={15} aria-hidden="true" /> Reset</button>}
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
        <p className="typing-score-note">Words per minute uses five correct characters as one word. Your score is not saved.</p>
        <div className="typing-coach-note"><strong>Try this:</strong> Aim for fewer mistakes first. Your speed will build with practice.</div>
      </aside>
    </section>
  )
}
