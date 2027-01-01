'use client'

import { ArrowRight, Lightbulb } from 'lucide-react'
import { useState, type FormEvent, type KeyboardEvent } from 'react'
import { resolvePattern } from '@/lib/brain-break/rules'
import type { Action, Pattern, Riddle } from '@/lib/brain-break/types'

export type Guess = { value: string; tone: 'correct' | 'close' | 'retry' }

export function HintChips({ hints, used, total, act }: { hints: readonly string[]; used: number; total: number; act(action: Action): void }) {
  return <div className="bb-hints"><div className="bb-hint-actions">{hints.map((hint, i) => <button key={hint} type="button" disabled={i !== used} onClick={() => act({ kind: 'hint' })}><Lightbulb size={16} aria-hidden="true" /> {['Clue', 'Wordplay / rule', 'Reveal help'][i]} <small>{i < used ? 'Opened' : total + i - used >= 1 ? '1-star cap' : '2-star cap'}</small></button>)}</div>{used > 0 && <ul className="bb-open-hints">{hints.slice(0, used).map(hint => <li key={hint}>{hint}</li>)}</ul>}</div>
}

function GuessForm({ value, setValue, onGuess, label, disabled }: { value: string; setValue(value: string): void; onGuess(value: string): void; label: string; disabled: boolean }) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (value.trim() && !disabled) onGuess(value.trim())
  }
  return <form onSubmit={submit} className="bb-guess-form"><label><span>{label}</span><input autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={80} value={value} disabled={disabled} onChange={event => setValue(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && (event.nativeEvent.isComposing || event.keyCode === 229)) event.preventDefault() }} /></label><button type="submit" disabled={!value.trim() || disabled} className="bb-primary">Check <ArrowRight size={16} aria-hidden="true" /></button></form>
}

export function RiddlePuzzle({ round, guesses, act, done, showSlots }: { round: Riddle; guesses: Guess[]; act(action: Action): void; done: boolean; showSlots: boolean }) {
  const [value, setValue] = useState('')
  let typed = 0
  return <div className="bb-puzzle-body">
    <article className="bb-riddle"><span className="bb-kicker">Riddle clue</span><p className="font-serif text-balance">{round.prompt}</p></article>
    {showSlots && <div className="bb-letter-slots" aria-hidden="true">{[...round.answers[0]].map((char, i) => /[a-z0-9]/i.test(char) ? <span key={i}>{value.replace(/[^a-z0-9]/gi, '')[typed++]?.toUpperCase() ?? ''}</span> : <i key={i}>{char.trim()}</i>)}</div>}
    <GuessForm value={value} setValue={setValue} label="Your answer" disabled={done} onGuess={answer => { act({ kind: 'guess', value: answer }); if (!done) setValue('') }} />
    {guesses.length > 0 && <ul className="bb-guesses" aria-label="Recent guesses">{guesses.slice(-5).map((guess, i) => <li key={i} data-tone={guess.tone}>{guess.value}{guess.tone === 'close' && ' · close'}</li>)}</ul>}
  </div>
}

export function Orientation({ shape, angle }: { shape: 'arrow' | 'diamond' | 'star' | 'moon'; angle: number }) {
  return <svg viewBox="0 0 48 48" role="img" aria-label={`${shape}, ${angle} degrees`}>
    <g fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" transform={`rotate(${angle} 24 24)`}>
      {shape === 'arrow' ? <path d="M24 9 36 23h-8v12h-8V23h-8Z" /> : shape === 'diamond' ? <path d="m24 9 15 15-15 15L9 24Z M24 13v6" /> : shape === 'star' ? <path d="m24 8 4.4 10.7L40 20l-8.9 7.6 2.5 11.2-9.6-6-9.6 6 2.5-11.2L8 20l11.6-1.3Z M24 13v5" /> : <path d="M34 15a15 15 0 1 0 4 16 14 14 0 0 1-4-16Z M24 9v6" />}
    </g>
  </svg>
}

export function PatternPuzzle({ round, seed, act, done, onSelect }: { round: Pattern; seed: number; act(action: Action): void; done: boolean; onSelect(): void }) {
  const [value, setValue] = useState('')
  const [selected, setSelected] = useState<string | null>(null)
  const { tiles, blank, options, instruction } = resolvePattern(round, seed)
  const visual = round.kind === 'visual'
  function choose(option: string) {
    if (done) return
    setSelected(option)
    onSelect()
  }
  function shortcuts(event: KeyboardEvent<HTMLDivElement>) {
    if (done || event.altKey || event.ctrlKey || event.metaKey || event.target instanceof HTMLInputElement || event.nativeEvent.isComposing || event.keyCode === 229) return
    const index = Number(event.key) - 1
    if (!Number.isInteger(index) || !options[index]) return
    event.preventDefault()
    choose(options[index])
  }
  return <div className="bb-puzzle-body" onKeyDown={shortcuts}>
    <p className="bb-instruction">{instruction}</p>
    <div className="bb-runway" data-matrix={visual && round.matrix || undefined} aria-label="Sequence">
      {tiles.map((tile, i) => <div className="bb-term-unit" key={i}>
        <span className="bb-term" data-target={i === blank || undefined}>{i === blank ? <span aria-label="Missing term">?</span> : visual ? <Orientation shape={round.shape} angle={Number(tile)} /> : tile}</span>
      </div>)}
    </div>
    {options.length > 0 ? <>
      <div className="bb-options" role="group" aria-label="Answer choices">{options.map((option, i) => <button type="button" key={option} disabled={done} aria-pressed={selected === option} aria-keyshortcuts={String(i + 1)} onClick={() => choose(option)}><kbd aria-hidden="true">{i + 1}</kbd>{visual ? <Orientation shape={round.shape} angle={Number(option)} /> : option}</button>)}</div>
      {!done && <button type="button" className="bb-primary bb-next" disabled={selected === null} onClick={() => {
        if (selected === null) return
        act({ kind: 'guess', value: selected })
        setSelected(null)
      }}>Check answer <ArrowRight size={16} aria-hidden="true" /></button>}
    </> : <GuessForm value={value} setValue={setValue} label="Missing term" disabled={done} onGuess={answer => { act({ kind: 'guess', value: answer }); setValue('') }} />}
  </div>
}
