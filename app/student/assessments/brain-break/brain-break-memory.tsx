'use client'

import { ArrowRight, Beaker, BookOpen, Bookmark, CalendarDays, ChevronRight, Circle, Clock3, Compass, Diamond, Droplet, Eraser, Eye, Fish, FlaskConical, FlaskRound, Footprints, Funnel, Hexagon, LampDesk, Layers3, Leaf, Moon, Orbit, Pencil, Pentagon, Pipette, RectangleHorizontal, Rocket, Ruler, Sailboat, Satellite, Sparkles, Square, Star, Telescope, TestTube, Trophy, Umbrella, createLucideIcon, type LucideIcon } from 'lucide-react'
import { useEffect, useState, type CSSProperties, type KeyboardEvent } from 'react'
import type { RoundState } from '@/lib/brain-break/engine'
import type { MemoryWave } from '@/lib/brain-break/types'

const Lantern = createLucideIcon('Lantern', [
  ['path', { d: 'M9 6V5a3 3 0 0 1 6 0v1M8 6h8l2 4-1 10H7L6 10l2-4ZM6 10h12M6 20h12', key: 'frame' }],
  ['path', { d: 'M10.5 16c0-1.1 1.5-2.5 1.5-2.5s1.5 1.4 1.5 2.5a1.5 1.5 0 0 1-3 0Z', key: 'flame' }],
])
const Ring = createLucideIcon('Ring', [
  ['circle', { cx: '12', cy: '12', r: '9', key: 'outer' }],
  ['circle', { cx: '12', cy: '12', r: '5', key: 'inner' }],
])
const Oval = createLucideIcon('Oval', [['ellipse', { cx: '12', cy: '12', rx: '6', ry: '9', key: 'outline' }]])
const Ellipse = createLucideIcon('Ellipse', [['ellipse', { cx: '12', cy: '12', rx: '9', ry: '6', key: 'outline' }]])

const icons = new Map<string, LucideIcon>([
  ['clock', Clock3], ['lantern', Lantern], ['star', Star], ['rocket', Rocket], ['compass', Compass],
  ['calendar', CalendarDays], ['trophy', Trophy], ['book', BookOpen], ['sparkle', Sparkles], ['moon', Moon],
  ['bookmark', Bookmark], ['desk lamp', LampDesk], ['circle', Circle], ['ring', Ring], ['oval', Oval], ['ellipse', Ellipse],
  ['kite', Diamond], ['rhombus', Diamond], ['square', Square], ['rectangle', RectangleHorizontal],
  ['chevron', ChevronRight], ['arrow', ArrowRight], ['pentagon', Pentagon], ['hexagon', Hexagon],
  ['umbrella', Umbrella], ['raindrop', Droplet], ['ruler', Ruler], ['pencil', Pencil], ['eraser', Eraser], ['leaf', Leaf],
  ['footprint', Footprints], ['boat', Sailboat], ['fish', Fish], ['telescope', Telescope], ['satellite', Satellite], ['orbit', Orbit],
  ['test tube', TestTube], ['pipette', Pipette], ['beaker', Beaker], ['conical flask', FlaskConical], ['round-bottom flask', FlaskRound], ['funnel', Funnel],
])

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
        const Icon = icons.get(card.label.toLowerCase())
        return <button type="button" key={index} className="bb-tile" data-face={face || undefined} data-matched={matched || undefined} aria-label={`Tile ${index + 1}${face ? `, ${card.label}` : ', face down'}${matched ? ', matched' : ''}`} aria-disabled={peeking || blocked || matched || revealed || undefined} onClick={() => { if (!peeking && !blocked && !matched && !revealed) flip(index) }}>
          <span className="bb-tile-inner"><span className="bb-tile-back" aria-hidden="true"><Layers3 size={21} /></span><span className="bb-tile-front" aria-hidden="true">{face && Icon && <Icon className="bb-tile-icon" size={24} strokeWidth={1.9} />}<span>{face ? card.label : ''}</span></span></span>
        </button>
      })}
    </div>
  </div>
}
