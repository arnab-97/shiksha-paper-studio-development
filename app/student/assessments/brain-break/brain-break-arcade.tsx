'use client'

import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Brain, Grid2X2, ListOrdered } from 'lucide-react'
import { createMemoryDeck, createPattern, pickRiddle, type MemorySymbol } from './brain-break-games'
import { ChoiceGame, MemoryGame } from './brain-break-rounds'

const games = {
  riddle: { title: 'Riddle Room', description: 'Solve a riddle, with a hint if you need one.', icon: Brain },
  pattern: { title: 'Pattern Detective', description: 'Spot the rule and finish the sequence.', icon: ListOrdered },
  memory: { title: 'Memory Match', description: 'Turn over tiles to find six matching pairs.', icon: Grid2X2 },
} as const

type GameId = keyof typeof games

type Game =
  | { id: 'riddle'; round: ReturnType<typeof pickRiddle> }
  | { id: 'pattern'; round: ReturnType<typeof createPattern> }
  | { id: 'memory'; deck: MemorySymbol[] }

const gameIds = Object.keys(games) as GameId[]

export default function BrainBreakArcade() {
  const [game, setGame] = useState<Game | null>(null)
  const [roundNumber, setRoundNumber] = useState(0)
  const heading = useRef<HTMLHeadingElement>(null)
  const gameButtons = useRef<Partial<Record<GameId, HTMLButtonElement | null>>>({})
  const lastGame = useRef<GameId | null>(null)
  const lastRiddle = useRef<string>(undefined)
  const lastRule = useRef<ReturnType<typeof createPattern>['rule']>(undefined)

  function start(id: GameId) {
    lastGame.current = id
    if (id === 'riddle') {
      const round = pickRiddle(lastRiddle.current)
      lastRiddle.current = round.id
      setGame({ id, round })
    } else if (id === 'pattern') {
      const round = createPattern(lastRule.current)
      lastRule.current = round.rule
      setGame({ id, round })
    } else {
      setGame({ id, deck: createMemoryDeck() })
    }
    setRoundNumber(number => number + 1)
  }

  useLayoutEffect(() => {
    if (!game && lastGame.current) gameButtons.current[lastGame.current]?.focus()
    else heading.current?.focus()
  }, [game])

  if (!game) return (
    <div className="brain-break-panel">
      <h3 ref={heading} tabIndex={-1}>Pick a quick puzzle</h3>
      <div className="brain-break-picker">
        {gameIds.map(id => {
          const { title, description, icon: Icon } = games[id]
          return <button key={id} ref={element => { gameButtons.current[id] = element }} className="brain-break-game" type="button" onClick={() => start(id)}>
            <span className="brain-break-game-icon"><Icon size={18} aria-hidden="true" /></span>
            <span><strong>{title}</strong><small>{description}</small></span>
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        })}
      </div>
    </div>
  )

  return (
    <div className="brain-break-panel">
      <h3 ref={heading} tabIndex={-1}>{games[game.id].title}</h3>
      <button className="portal-button brain-break-back" type="button" onClick={() => setGame(null)}><ArrowLeft size={16} aria-hidden="true" /> All games</button>
      {game.id === 'memory' ? <MemoryGame key={roundNumber} deck={game.deck} onReplay={() => start(game.id)} /> : <ChoiceGame key={roundNumber} round={game.round} terms={game.id === 'pattern' ? game.round.terms : undefined} onReplay={() => start(game.id)} />}
    </div>
  )
}
