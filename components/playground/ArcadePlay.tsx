'use client'
import { useRef, useState, useEffect, type PointerEvent } from 'react'
import { BuddyIllustration } from '@/app/student/pip-mascot-art'
import { buddyIds } from '@/app/student/pip-buddies'
import { Atom, Pi, FlaskConical, Magnet, Orbit, Rocket } from 'lucide-react'
import { drawing, math, sentence, word, type Game, type Input } from '@/lib/playground/arcade'
import { questions } from '@/lib/playground/games'
const cards = [Atom, Pi, FlaskConical, Magnet, Orbit],
  labels = [
    'Pip · Fox',
    'Olive · Owl',
    'Clover · Rabbit',
    'Pebble · Otter',
    'Puppy',
    'Atom',
    'Pi',
    'Chemistry',
    'Magnet',
    'Orbit',
  ]
const colors = ['#142340', '#c02c65', '#1466bb', '#188469', '#ea9622']
type Props = { g: Game; i: number; send: (v: Input) => void }
function Sketch({ g, i, send }: Props) {
  const ref = useRef<HTMLCanvasElement>(null),
    path = useRef<number[]>([]),
    [color, setColor] = useState(0),
    [size, setSize] = useState(4)
  function draw() {
    const c = ref.current?.getContext('2d')
    if (!c) return
    c.clearRect(0, 0, 360, 210)
    c.lineCap = 'round'
    c.lineJoin = 'round'
    for (const [ink, w, ...p] of [...g.lines, path.current]) {
      if (!p.length) continue
      c.strokeStyle = colors[ink] ?? colors[0]
      c.lineWidth = Math.min(16, w)
      c.beginPath()
      c.moveTo(p[0], p[1])
      for (let j = 2; j < p.length; j += 2) c.lineTo(p[j], p[j + 1])
      c.stroke()
    }
  }
  useEffect(draw, [g.lines])
  const active = g.turn === i && !g.pause
  function point(e: PointerEvent<HTMLCanvasElement>) {
    if (!active || !e.currentTarget.hasPointerCapture(e.pointerId)) return
    const r = e.currentTarget.getBoundingClientRect()
    const x = Math.max(0, Math.min(360, Math.round(((e.clientX - r.left) * 360) / r.width))),
      y = Math.max(0, Math.min(210, Math.round(((e.clientY - r.top) * 210) / r.height)))
    path.current.push(x, y)
    if (path.current.length >= 42) {
      send(path.current)
      path.current = [color, size, x, y]
    }
    draw()
  }
  return (
    <>
      <canvas
        ref={ref}
        width={360}
        height={210}
        aria-label="Drawing board"
        style={{ width: '100%', background: '#fff', borderRadius: 12, touchAction: 'none' }}
        onPointerDown={(e) => {
          if (active) {
            e.currentTarget.setPointerCapture(e.pointerId)
            path.current = [color, size]
            point(e)
          }
        }}
        onPointerMove={point}
        onLostPointerCapture={() => {
          if (path.current.length > 4) send(path.current)
          path.current = []
        }}
      />
      {active && (
        <div className="pg-row">
          {colors.map((c, i) => (
            <button
              key={c}
              aria-label={'Brush ' + (i + 1)}
              aria-pressed={i === color}
              style={{
                background: c,
                width: 23,
                height: 23,
                borderRadius: 20,
                outline: i === color ? '2px solid currentColor' : 'none',
              }}
              onClick={() => setColor(i)}
            />
          ))}
          <input
            type="range"
            min={1}
            max={14}
            aria-label="Brush width"
            style={{ width: 80 }}
            value={size}
            onChange={(e) => setSize(+e.target.value)}
          />
          {['Undo', 'Clear'].map((t) => (
            <button key={t} className="pg-button" onClick={() => send(t.toLowerCase())}>
              {t}
            </button>
          ))}
        </div>
      )}
    </>
  )
}
export function ArcadePlay({ g, i, send }: Props) {
  const [value, setValue] = useState(''),
    [hint, setHint] = useState(false),
    [tries, setTries] = useState(0),
    [wrong, setWrong] = useState(false)
  const mine = g.turn === i,
    n = g.steps[i],
    q = questions[n],
    text = sentence(g),
    [term, definition] = word(g),
    answer = drawing(g)[0]
  const form = (label: string) => (
    <form
      className="pg-row"
      onSubmit={(e) => {
        e.preventDefault()
        if (!value.trim()) return
        send(value)
        setWrong(g.game === 5 ? value.trim().toLowerCase() !== term : g.game === 3 ? +value !== math(g.seed + n)[1] : false)
        setValue('')
      }}
    >
      <input
        autoFocus
        aria-label={label}
        placeholder={label}
        value={value}
        maxLength={60}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.nativeEvent.isComposing || e.keyCode === 229)) e.stopPropagation()
        }}
      />
      <button className="pg-button pg-primary">Send</button>
    </form>
  )
  switch (g.game) {
    case 0:
      return q ? (
        <>
          <strong>
            {n + 1}/5 · {q.prompt}
          </strong>
          <div className="pg-game-choices">
            {q.options.map((a, j) => (
              <button className="pg-button" key={a} onClick={() => send(j)}>
                {a}
              </button>
            ))}
          </div>
        </>
      ) : (
        <p>Waiting for your opponent…</p>
      )
    case 1:
      return (
        <>
          <strong>{mine ? 'Your turn · choose a column' : 'Opponent’s turn'}</strong>
          <div className="pg-four">
            {Array.from({ length: 7 }, (_, x) => (
              <button key={x} aria-label={'Column ' + (x + 1)} disabled={!mine || !!g.board[x]} onClick={() => send(x)}>
                {Array.from({ length: 6 }, (_, y) => (
                  <span key={y} data-side={g.board[y * 7 + x]} />
                ))}
              </button>
            ))}
          </div>
        </>
      )
    case 2:
      return (
        <>
          {g.ids.map((id, j) => (
            <div key={id} className="pg-lane">
              <Rocket size={20} style={{ marginLeft: `${(94 * g.steps[j]) / text.length}%` }} />
            </div>
          ))}
          <p>
            <strong style={{ color: 'var(--pg-brand)' }}>{text.slice(0, value.length)}</strong>
            {text.slice(value.length)}
          </p>
          <input
            autoFocus
            aria-label="Type the sentence"
            autoComplete="off"
            spellCheck={false}
            disabled={value === text}
            value={value}
            onPaste={(e) => e.preventDefault()}
            onChange={(e) => {
              const v = e.target.value
              setTries((t) => t + 1)
              if (text.startsWith(v) && v.length === value.length + 1) {
                setValue(v)
                send(v)
                setWrong(false)
              } else setWrong(true)
            }}
          />
          <small>
            {Math.round((value.length * 12) / Math.max(1, g.elapsed))} WPM ·{' '}
            {Math.round((value.length * 100) / Math.max(1, tries))}% accuracy {wrong ? '· Try that key again' : ''}
          </small>
        </>
      )
    case 3:
      return (
        <>
          <strong>
            Team {i % 2 ? 'B' : 'A'} · {g.chain[i]} in a row {g.chain[i] >= 3 ? '· Double pull' : ''}
          </strong>
          <div className="pg-rope">
            A <progress max={20} value={10 - g.rope} /> B
          </div>
          <h3>{math(g.seed + n)[0]}</h3>
          {form('Your answer')}
          {wrong && <small>Missed that pull. Try the next question.</small>}
        </>
      )
    case 4:
      return (
        <>
          <strong>{mine ? 'Your turn' : 'Opponent’s turn'} · Match to play again</strong>
          <div className="pg-cards" style={{ gridTemplateColumns: `repeat(${g.board.length / 4},1fr)` }}>
            {g.board.map((v, j) => {
              const Icon = cards[v - 5] ?? Atom,
                show = g.won.includes(j) || g.shown.includes(j)
              return (
                <button
                  className="pg-button"
                  key={j}
                  disabled={!mine || show || !!g.pause}
                  onClick={() => send(j)}
                  aria-label={show ? labels[v] : 'Card ' + (j + 1)}
                >
                  {show ? (
                    <>
                      {buddyIds[v] ? <BuddyIllustration id={buddyIds[v]} /> : <Icon size={18} />}
                      <small>{labels[v]?.split(' · ')[0]}</small>
                    </>
                  ) : (
                    '?'
                  )}
                </button>
              )
            })}
          </div>
        </>
      )
    case 5:
      return (
        <>
          <small>Word {g.round + 1} of 5</small>
          {g.pause ? (
            <p>
              <strong>{term}</strong> · {definition}
            </p>
          ) : (
            <>
              <h3>{(term.slice(2) + term.slice(0, 2)).toUpperCase().split('').join(' ')}</h3>
              {form('Unscramble the word')}
              <button className="pg-button" onClick={() => setHint(true)}>
                {hint ? 'Starts with ' + term[0].toUpperCase() : 'Reveal one letter'}
              </button>
              {wrong && <small>Not quite. Try again.</small>}
            </>
          )}
        </>
      )
    default:
      return (
        <>
          <strong>
            {g.pause
              ? 'Answer: ' + answer
              : mine
                ? 'Draw: ' + answer
                : 'Guess: ' + answer[0] + ' _'.repeat(answer.length - 1)}
          </strong>
          <Sketch g={g} i={i} send={send} />
          {g.chat.map((line, k) => (
            <small key={k}>{line}</small>
          ))}
          {!mine && !g.pause && form('Guess the drawing')}
        </>
      )
  }
}
