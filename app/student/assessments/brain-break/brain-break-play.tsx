'use client'

import { ArrowRight, Check, Clock3, Crown, Flame, Lightbulb, Map, RotateCcw, Star, Volume2, VolumeX } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { levelChallenge } from '@/lib/brain-break/catalog'
import { applyAction, maxActions, newRound, resultFor, settleMemory } from '@/lib/brain-break/engine'
import { resolvePattern } from '@/lib/brain-break/rules'
import type { Action, Attempt, Level, Receipt, Stats } from '@/lib/brain-break/types'
import { gameDetails, PipNote, Stars } from './brain-break-map'
import { MemoryPuzzle } from './brain-break-memory'
import { HintChips, PatternPuzzle, RiddlePuzzle, type Guess } from './brain-break-puzzles'

export type RewardState = { status: 'waiting' | 'practice' | 'preview' | 'error' | 'expired' } | { status: 'confirmed'; receipt: Receipt }
const formatTime = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`

function Elapsed({ start, target }: { start: number; target?: number }) {
  const [elapsed, setElapsed] = useState(0)
  useEffect(() => {
    const tick = () => setElapsed(Date.now() - start)
    tick()
    const timer = setInterval(tick, 500)
    return () => clearInterval(timer)
  }, [start])
  const remaining = target === undefined ? null : Math.max(0, target * 1000 - elapsed)
  return <span className="bb-clock" style={{ '--bb-clock': `${remaining === null ? 100 : (remaining / (target! * 1000)) * 100}%` } as CSSProperties}><Clock3 size={16} aria-hidden="true" /> <span className="sr-only">{remaining === null ? 'Elapsed time' : 'Gold pace remaining'} </span>{formatTime(remaining ?? elapsed)}</span>
}

export function Play({ level, attempt, preview, ranked, sound, toggleSound, map, restart, finish }: { level: Level; attempt: Attempt; preview: boolean; ranked: boolean; sound: boolean; toggleSound(): void; map(): void; restart(): void; finish(stats: Stats, trace: Action[], showResults?: boolean): void }) {
  const seed = attempt.seed
  const challenge = levelChallenge(level)
  const showSlots = challenge === 'easy' || challenge === 'moderate'
  const [state, setState] = useState(() => newRound(level, seed))
  const [started] = useState(() => Date.now())
  const [guesses, setGuesses] = useState<Guess[]>([])
  const [notice, setNotice] = useState('')
  const [exhausted, setExhausted] = useState(false)
  const [showRecap, setShowRecap] = useState(false)
  const trace = useRef<Action[]>([])
  const headline = useRef<HTMLHeadingElement>(null)
  const nextButton = useRef<HTMLButtonElement>(null)
  const recap = useRef<{ stats: Stats; actions: Action[] } | null>(null)
  const boardHeld = state.feedback === 'shift' || (level.game === 'memory' && state.feedback === 'retry')
  useLayoutEffect(() => { headline.current?.focus() }, [state.index])
  useEffect(() => { if (state.status === 'between' || showRecap) nextButton.current?.focus() }, [state.status, showRecap])
  useEffect(() => {
    if (!boardHeld) return
    const shift = state.feedback === 'shift'
    const timer = setTimeout(() => {
      setState(previous => shift ? settleMemory(previous) : { ...previous, picked: [], feedback: null })
      if (shift) setNotice('Unmatched cards have moved one place.')
    }, shift ? 1200 : 820)
    return () => clearTimeout(timer)
  }, [boardHeld, state.feedback])

  function act(action: Action) {
    if (exhausted || state.status !== 'playing' || boardHeld) return
    const updated = applyAction(level, seed, state, action)
    if (!updated) return
    trace.current.push(action)
    if (level.game === 'riddle' && action.kind === 'guess' && updated.feedback !== 'hint' && updated.feedback !== null && updated.feedback !== 'shift') {
      const tone = !showSlots && updated.feedback === 'close' ? 'retry' : updated.feedback
      setGuesses(previous => [...previous.slice(-4), { value: action.value, tone }])
    }
    setState(updated)
    if (updated.feedback === 'shift') setNotice('Board shift coming: the unmatched cards will move one place.')
    else if (updated.feedback === 'close' && showSlots) setNotice('Very close! Check your spelling.')
    else if (updated.feedback === 'retry' || updated.feedback === 'close') setNotice(level.game === 'memory' ? 'Not a set. Remember where you saw each card.' : 'Not quite. Try another answer.')
    else if (updated.feedback === 'correct') setNotice(level.game === 'memory' ? 'Matched!' : 'Correct!')
    else if (updated.feedback === 'hint') setNotice('Hint opened.')
    else setNotice('')
    if (updated.status === 'complete') {
      const result = resultFor(level, updated, Date.now() - started)
      if (level.game === 'pattern') {
        recap.current = { stats: result, actions: trace.current.slice() }
        finish(result, recap.current.actions, false)
        setShowRecap(true)
      } else finish(result, trace.current.slice())
    } else if (trace.current.length >= maxActions) setExhausted(true)
  }

  const round = level.rounds[state.index]
  const done = state.status !== 'playing'
  const hintText = level.game === 'riddle' ? level.rounds[state.index].hints.slice(0, showSlots ? 3 : challenge === 'hard' ? 2 : 1) : []
  const pip = level.game === 'memory' ? 'Build a mental picture of neighbouring cards. A matched set stays on the board.' : level.game === 'riddle' ? 'Read each condition carefully before making a guess.' : 'Test your idea against the whole pattern before checking your answer.'
  return <div className="bb-play">
    <div className="bb-hud" aria-label="Gameplay controls">
      <button type="button" onClick={map}><Map size={16} aria-hidden="true" /> Map</button>
      <span className="bb-location">{level.pack === 'remix' ? 'Remix' : level.pack === 'ny2027' ? `NY · Lvl ${level.number}` : `Ch. ${level.chapter} · Lvl ${level.number}`}</span>
      <span className="bb-combo" data-hot={state.combo >= 2 || undefined}><Flame size={16} aria-hidden="true" /> Combo ×{state.combo}</span>
      {level.game === 'memory' ? <span><Clock3 size={16} aria-hidden="true" /> {state.moves} moves</span> : <Elapsed start={started} target={level.game === 'pattern' ? level.speedSeconds : undefined} />}
      {level.game === 'riddle' && <span><Lightbulb size={16} aria-hidden="true" /> {state.hints} hints</span>}
      <button type="button" onClick={toggleSound} aria-pressed={sound} aria-label="Sound">{sound ? <Volume2 size={17} aria-hidden="true" /> : <VolumeX size={17} aria-hidden="true" />} <span className="bb-hud-text">Sound</span></button>
      <button type="button" onClick={restart} aria-label="Restart level"><RotateCcw size={16} aria-hidden="true" /> <span className="bb-hud-text">Restart</span></button>
    </div>
    <div className="bb-rail" role="progressbar" aria-label="Rounds complete" aria-valuenow={state.index + Number(done)} aria-valuemax={level.rounds.length}><span style={{ width: `${(state.index + Number(done)) * 100 / level.rounds.length}%` }} /></div>
    <header className="bb-game-head"><span className="bb-kicker">{level.boss && <Crown size={16} aria-hidden="true" />} {level.boss ? level.game === 'riddle' ? 'Riddle gauntlet' : level.game === 'pattern' ? 'Speed audit' : 'Multi-wave milestone' : gameDetails[level.game].title} <span aria-hidden="true">·</span> {level.game === 'memory' ? 'Wave' : 'Round'} {state.index + 1} / {level.rounds.length}</span><h2 key={state.index} ref={headline} className="font-serif text-balance" tabIndex={-1}>{level.game === 'pattern' ? 'Find the pattern' : round.title}</h2>{preview ? <span className="bb-mode">Preview · no progress or rewards</span> : !ranked && <span className="bb-mode">{level.pack === 'remix' ? 'Remix · no Study Desk rewards' : 'Practice · local mastery only'}</span>}</header>
    {level.game === 'riddle' && <RiddlePuzzle key={state.index} round={level.rounds[state.index]} guesses={guesses} done={done || exhausted} showSlots={showSlots} act={act} />}
    {level.game === 'pattern' && <PatternPuzzle key={state.index} round={level.rounds[state.index]} seed={seed + state.index} done={done || exhausted} onSelect={() => setNotice('')} act={act} />}
    {level.game === 'memory' && <MemoryPuzzle key={state.index} wave={level.rounds[state.index]} state={state} blocked={boardHeld || done || exhausted} flip={index => act({ kind: 'flip', index })} />}
    <p className="bb-feedback" role="status">{notice || (exhausted ? 'This attempt has reached its limit. Restart to try again.' : '\u00a0')}</p>
    {exhausted && <button className="bb-primary" type="button" onClick={restart}>Restart this level <RotateCcw size={16} aria-hidden="true" /></button>}
    {!done && !exhausted && hintText.length > 0 && <HintChips hints={hintText} used={state.shownHints} total={state.hints} act={act} />}
    {(state.status === 'between' || showRecap) && <button ref={nextButton} type="button" className="bb-primary bb-next" onClick={() => {
      if (showRecap && recap.current) finish(recap.current.stats, recap.current.actions)
      else { setState(newRound(level, seed, state)); setGuesses([]); setNotice('') }
    }}>{showRecap ? 'See results' : level.game === 'memory' ? 'Next wave' : 'Next puzzle'} <ArrowRight size={17} aria-hidden="true" /></button>}
    <PipNote text={state.shownHints ? hintText[state.shownHints - 1] : state.combo >= 2 && notice ? 'Nice run! Keep that rhythm.' : pip} mood={state.shownHints ? 'hint' : state.combo >= 2 ? 'correct' : undefined} season={level.pack === 'ny2027'} />
  </div>
}

export function Results({ level, stats, reward, next, replay, map, retry, advance }: { level: Level; stats: Stats; reward: RewardState; next: Level | null; replay(): void; map(): void; retry(): void; advance(): void }) {
  const notes = level.game === 'riddle' ? level.rounds.map(round => `${round.explanation} ${round.fact}`) : level.game === 'pattern' ? level.rounds.map(round => {
    const { answer, explanation } = resolvePattern(round, 0)
    return `Answer: ${answer}${round.kind === 'visual' ? '°' : ''}. ${explanation}`
  }) : level.rounds.map(wave => wave.note)
  return <section className="bb-results">
    <div className="bb-result-hero"><span className="bb-kicker"><Check size={16} aria-hidden="true" /> {level.boss ? 'Milestone complete' : 'Puzzle complete'}</span><h2 tabIndex={-1} data-bb-heading className="font-serif text-balance">{level.title}</h2><Stars count={stats.stars} reveal /></div>
    <dl className="bb-stats"><div><dt>Time</dt><dd>{formatTime(stats.timeMs)}</dd></div><div><dt>{level.game === 'memory' ? 'Moves' : 'Hints'}</dt><dd>{level.game === 'memory' ? stats.moves : stats.hints}</dd></div><div><dt>Accuracy</dt><dd>{stats.accuracy}%</dd></div></dl>
    <div className="bb-reward-status" aria-live="polite"><Star size={17} aria-hidden="true" />{reward.status === 'confirmed' ? reward.receipt.kind === 'none' ? 'No new Study Desk reward for this replay.' : <><strong>{reward.receipt.kind === 'first' ? 'First clear!' : 'New star record!'}</strong> +{reward.receipt.xp} XP · +{reward.receipt.stars} Study Desk stars</> : reward.status === 'waiting' ? 'Verifying your Study Desk reward…' : reward.status === 'error' ? <>Mastery saved. Rewards could not be confirmed. <button type="button" onClick={retry}>Retry reward</button></> : reward.status === 'expired' ? 'Mastery saved. The reward attempt expired. Replay to try for credit.' : reward.status === 'preview' ? 'Dev Preview: no mastery or Study Desk rewards saved.' : 'No Study Desk XP or stars were awarded for this practice run.'}</div>
    <PipNote text={notes[0]} title="Why it works" mood="clear" season={level.pack === 'ny2027'} />
    {notes.length > 1 && <details className="bb-debrief"><summary>Notes for the other rounds</summary><ol>{notes.slice(1).map((note, index) => <li key={index}>{note}</li>)}</ol></details>}
    <div className="bb-result-actions">{next && <button type="button" className="bb-primary" onClick={advance}>Next level <ArrowRight size={17} aria-hidden="true" /></button>}<button type="button" onClick={replay}><RotateCcw size={17} aria-hidden="true" /> {level.pack === 'remix' ? 'New remix' : stats.stars < 3 ? 'Replay for 3 stars' : 'Replay level'}</button><button type="button" onClick={map}><Map size={17} aria-hidden="true" /> Level map</button></div>
  </section>
}
