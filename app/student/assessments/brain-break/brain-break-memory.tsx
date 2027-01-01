'use client'

import { BookOpen, CalendarDays, Compass, Diamond, Eye, Hourglass, Lamp, Moon, Rocket, Sparkles, Star, Trophy } from 'lucide-react'
import { useEffect, useState, type CSSProperties, type KeyboardEvent } from 'react'
import type { RoundState } from '@/lib/brain-break/engine'
import type { MemoryWave } from '@/lib/brain-break/types'

const motifs = [Hourglass, Lamp, Star, Rocket, Compass, CalendarDays, Trophy, BookOpen, Sparkles, Moon]
const motifNames = ['clock', 'lantern', 'star', 'rocket', 'compass', 'calendar', 'trophy', 'book', 'sparkle', 'moon']

export function MemoryPuzzle({ wave, state, flip, blocked }: { wave: MemoryWave; state: RoundState; flip(index: number): void; blocked: boolean }) {
  const [peeking, setPeeking] = useState(true)
  useEffect(() => {
    const timer = setTimeout(() => setPeeking(false), wave.peekMs)
    return () => clearTimeout(timer)
  }, [wave.peekMs])
  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (!(event.target instanceof HTMLButtonElement)) return
    const keys: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -wave.columns, ArrowDown: wave.columns }
    if (!(event.key in keys)) return
    event.preventDefault()
    const buttons = Array.from(event.currentTarget.querySelectorAll('button'))
    const index = buttons.indexOf(event.target)
    buttons[Math.min(buttons.length - 1, Math.max(0, index + keys[event.key]))]?.focus()
  }
  const first = wave.three / (wave.two + 3), second = wave.two / (wave.two + 3)
  return <div className="bb-puzzle-body bb-memory">
    <p className="bb-instruction">{wave.size === 3 ? 'Find three related cards to complete each set.' : 'Turn over two cards at a time to find each matching pair.'} {wave.shift && 'After every third miss, unmatched cards move one place.'}</p>
    <div className="bb-memory-meta"><span role="status"><Eye size={16} aria-hidden="true" /> {peeking ? 'Look closely — opening peek' : `${state.matched.length / wave.size} of ${wave.groups.length} sets found`}</span>{peeking && <button type="button" onClick={() => setPeeking(false)}>Start now</button>}</div>
    {peeking && <div className="bb-peek-rail" aria-hidden="true"><span style={{ animationDuration: `${wave.peekMs}ms` }} /></div>}
    <div className="bb-move-meter"><span>Moves this wave: {state.waveMoves}</span><div className="bb-move-ticks"><div className="bb-rail" aria-hidden="true"><span style={{ width: `${Math.min(100, state.waveMoves * 100 / (wave.two + 3))}%` }} /><i style={{ insetInlineStart: `${first * 100}%` }} /><i style={{ insetInlineStart: `${second * 100}%` }} /></div><div><span aria-label={`Three stars up to ${wave.three} moves`}>3<Star size={12} aria-hidden="true" /> ≤{wave.three}</span><span aria-label={`Two stars up to ${wave.two} moves`}>2<Star size={12} aria-hidden="true" /> ≤{wave.two}</span><span aria-label={`One star above ${wave.two} moves`}>1<Star size={12} aria-hidden="true" /> &gt;{wave.two}</span></div></div></div>
    <div className="bb-board" style={{ '--bb-columns': wave.columns, '--bb-peek': `${wave.peekMs}ms` } as CSSProperties} onKeyDown={navigate} data-shift={state.feedback === 'shift' || undefined} data-fade={peeking && wave.fade || undefined}>
      {state.board.map((card, index) => {
        const matched = state.matched.includes(card.id), revealed = state.picked.includes(index), face = peeking || matched || revealed
        const named = motifNames.indexOf(card.label.toLowerCase())
        const Icon = motifs[named >= 0 ? named : card.motif]
        return <button type="button" key={index} className="bb-tile" data-face={face || undefined} data-matched={matched || undefined} aria-label={`Tile ${index + 1}${face ? `, ${card.label}` : ', face down'}${matched ? ', matched' : ''}`} aria-disabled={peeking || blocked || matched || revealed || undefined} onClick={() => { if (!peeking && !blocked && !matched && !revealed) flip(index) }}>
          <span className="bb-tile-inner"><span className="bb-tile-back" aria-hidden="true"><Diamond size={20} /></span><span className="bb-tile-front" aria-hidden="true">{wave.motifs && <Icon size={19} />}<span>{face ? card.label : ''}</span></span></span>
        </button>
      })}
    </div>
  </div>
}
