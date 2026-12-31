import { useEffect, useReducer, useState } from 'react'
import { Check, Diamond, Heart, Leaf, Lightbulb, Moon, RotateCcw, Sparkles, Star, Sun } from 'lucide-react'
import { memoryReducer, startMemory, type ChoiceRound, type MemorySymbol } from './brain-break-games'

const symbols = { Star, Moon, Leaf, Sun, Heart, Diamond }

function ReplayButton({ onReplay }: { onReplay: () => void }) {
  return <button className="portal-button brain-break-replay" type="button" onClick={onReplay}><RotateCcw size={16} aria-hidden="true" /> Play again</button>
}

function CompletionMark() {
  return <span className="brain-break-completion-mark" aria-hidden="true"><Check size={18} /><Sparkles className="brain-break-completion-spark" size={23} /></span>
}

export function ChoiceGame({ round, terms, onReplay }: { round: ChoiceRound; terms?: number[]; onReplay: () => void }) {
  const [selected, setSelected] = useState<string>()
  const [hintOpen, setHintOpen] = useState(false)
  const solved = selected === round.answer

  return (
    <div className="brain-break-round">
      <p className="brain-break-prompt text-pretty">{round.prompt}</p>
      {terms && <>
        <p className="brain-break-terms" aria-hidden="true">{terms.map((term, index) => <span key={index}>{term}</span>)}<span>?</span></p>
        <p className="sr-only">Sequence: {terms.join(', ')}, missing number.</p>
      </>}
      <div className="brain-break-answers" role="group" aria-label="Answer choices">
        {round.choices.map(choice => {
          const current = selected === choice
          return <button key={choice} className="brain-break-answer" type="button" aria-disabled={solved || current} data-result={current ? solved ? 'correct' : 'retry' : undefined} onClick={() => { if (!solved && !current) setSelected(choice) }}>
            {choice}{current && (solved ? <Check size={16} aria-hidden="true" /> : <span aria-hidden="true">↺</span>)}
          </button>
        })}
      </div>
      {round.hint && !solved && <button className="portal-button brain-break-back" type="button" aria-expanded={hintOpen} onClick={() => setHintOpen(!hintOpen)}><Lightbulb size={16} aria-hidden="true" />{hintOpen ? 'Hide hint' : 'Show hint'}</button>}
      <div className="brain-break-live" role="status" aria-atomic="true">
        {hintOpen && !solved && <p className="brain-break-hint">{round.hint}</p>}
        {selected && (solved ? <p className="brain-break-feedback brain-break-success"><CompletionMark /><span><strong>That&apos;s right!</strong> {round.explanation}</span></p> : <p className="brain-break-feedback">Not quite. Try another answer.</p>)}
      </div>
      {solved && <ReplayButton onReplay={onReplay} />}
    </div>
  )
}

export function MemoryGame({ deck, onReplay }: { deck: MemorySymbol[]; onReplay: () => void }) {
  const [state, dispatch] = useReducer(memoryReducer, deck, startMemory)
  const waiting = state.open.length === 2
  const complete = state.matched.length === deck.length

  useEffect(() => {
    if (!waiting) return
    const timer = window.setTimeout(() => dispatch({ type: 'conceal' }), 1400)
    return () => window.clearTimeout(timer)
  }, [waiting])

  return (
    <div className="brain-break-round">
      <p>Flip two tiles to find a pair. Take as long as you like.</p>
      <div className="brain-break-memory-stats"><span>{state.matched.length / 2} / {deck.length / 2} pairs</span><span>{state.moves} {state.moves === 1 ? 'move' : 'moves'}</span></div>
      <div className="brain-break-memory" role="group" aria-label="Memory tiles">
        {deck.map((symbol, index) => {
          const matched = state.matched.includes(index)
          const revealed = state.open.includes(index)
          const Icon = symbols[symbol]
          return <button key={index} className="brain-break-tile" type="button" data-face={matched ? 'matched' : revealed ? 'revealed' : 'hidden'} aria-label={`Tile ${index + 1}: ${matched ? `${symbol}, matched` : revealed ? `${symbol}, revealed` : 'hidden'}`} aria-disabled={waiting || matched || revealed} onClick={() => dispatch({ type: 'flip', index })}>
            {matched || revealed ? <Icon size={22} aria-hidden="true" /> : <span aria-hidden="true">?</span>}
            {matched && <Check className="brain-break-tile-check" size={12} aria-hidden="true" />}
          </button>
        })}
      </div>
      <div className="brain-break-live" role="status" aria-atomic="true">
        {state.feedback && <p className={`brain-break-feedback${complete ? ' brain-break-success' : ''}`}>{complete && <CompletionMark />}<span>{state.feedback}</span></p>}
      </div>
      {complete && <ReplayButton onReplay={onReplay} />}
    </div>
  )
}
