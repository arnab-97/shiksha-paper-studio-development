'use client'
import { Dialog } from '@base-ui/react/dialog'
import { Gamepad2, X, Brain, Grid3X3, Rocket, Calculator, Layers, SpellCheck, Pencil, Trophy } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { arcadeBus } from '@/lib/playground/campusRoom'
import { stations } from '@/lib/playground/collision'
import { usePlaygroundStore } from '@/lib/playground/store'
import { bot, capacity, createGame, matchSchema, play, tick, winners, type Game, type Input } from '@/lib/playground/arcade'
import { ArcadePlay } from './ArcadePlay'
const icons = [Brain, Grid3X3, Rocket, Calculator, Layers, SpellCheck, Pencil, Trophy]
type Props = {
  me: string
  open: boolean
  close: () => void
  cabinet: number
  travel: () => void
  inside: boolean
  invitedCode: string
  notify: (s: string) => void
}
export function GameZoneModal({ me, open, close, cabinet, travel, inside, invitedCode, notify }: Props) {
  const contacts = usePlaygroundStore((s) => s.world.contacts)
  const [selected, select] = useState(-2),
    [big, setBig] = useState(false),
    [code, setCode] = useState(''),
    [hint, message] = useState(''),
    [invite, setInvite] = useState('')
  const [game, setGame] = useState<Game | null>(null),
    current = useRef<Game | null>(null),
    pending = useRef(''),
    last = useRef(0),
    sent = useRef(0),
    nextBot = useRef(0)
  const [stats, setStats] = useState({ plays: 0, wins: 0, streak: 0, xp: 0 })
  const name = (id: string) =>
    id === me ? 'You' : id === 'bot' ? 'Bot' : (contacts.find((c) => c.id === id)?.name.split(' ')[0] ?? 'Classmate')
  function commit(g: Game | null, publish = true) {
    const previous = current.current
    if (g?.phase === 'finished' && previous?.phase === 'playing') {
      const won = winners(g).includes(g.ids.indexOf(me))
      setStats((s) => ({
        plays: s.plays + 1,
        wins: s.wins + Number(won),
        streak: won ? s.streak + 1 : 0,
        xp: s.xp + (won ? 25 : 5),
      }))
    }
    if (g && publish && g.ids[0] === me && g.code) {
      g.rev++
      arcadeBus.send?.({ type: 'state', g })
      sent.current = performance.now()
    }
    current.current = g
    setGame(g)
  }
  function leave() {
    const g = current.current
    if (g?.code) arcadeBus.send?.({ type: 'leave', code: g.code })
    commit(null)
    pending.current = ''
    message('')
  }
  useEffect(() => {
    if (open) {
      select(cabinet)
      setCode(invitedCode || invite)
      message('')
    } else leave()
  }, [open, cabinet, invitedCode])
  useEffect(() => {
    const receive = (id: string, data: unknown) => {
      const friend = usePlaygroundStore.getState().world.contacts.find((c) => c.id === id)
      if (!friend || friend.muted || !data || typeof data !== 'object') return
      const m = data as Record<string, unknown>,
        g = current.current
      if (
        m.type === 'invite' &&
        m.to === me &&
        friend.relationship === 'friend' &&
        typeof m.code === 'string' &&
        /^[A-F0-9]{6}$/.test(m.code)
      ) {
        setInvite(m.code)
        setCode(m.code)
        notify(`${friend.name} invited you. Game Zone · ${m.code}`)
        return
      }
      if (m.type === 'state') {
        if (!pending.current && !g?.code) return
        const r = matchSchema.safeParse(m.g)
        if (!r.success) return
        const next = r.data
        if (
          next.ids[0] !== id ||
          !next.ids.includes(me) ||
          next.code !== (g?.code || pending.current) ||
          next.ids.length > capacity[next.game] ||
          next.steps.length !== next.ids.length ||
          next.score.length !== next.ids.length
        )
          return
        if (g && (id !== g.ids[0] || next.epoch < g.epoch || (next.epoch === g.epoch && next.rev <= g.rev))) return
        pending.current = ''
        last.current = performance.now()
        message('')
        setInvite('')
        select(next.game)
        commit(next, false)
        return
      }
      if (!g?.code || m.code !== g.code) return
      const i = g.ids.indexOf(id)
      if (m.type === 'leave' && i >= 0) {
        if (i === 0) {
          commit(null)
          message('The host left the room.')
        } else if (g.ids[0] === me) {
          const ids = g.ids.filter((x) => x !== id)
          const lobby = createGame(g.game, ids, g.code, g.board.length === 20, g.epoch + 1)
          lobby.phase = 'waiting'
          commit(lobby)
        }
        return
      }
      if (g.ids[0] !== me) return
      if (m.type === 'join' && g.phase === 'waiting' && i < 0 && g.ids.length < capacity[g.game]) {
        const next = createGame(g.game, [...g.ids, id], g.code, g.board.length === 20, g.epoch + 1)
        next.phase = 'waiting'
        commit(next)
      }
      if (
        m.type === 'input' &&
        i > 0 &&
        m.epoch === g.epoch &&
        m.round === g.round &&
        (typeof m.v === 'number' || (typeof m.v === 'string' && m.v.length <= 80) || Array.isArray(m.v))
      ) {
        const next = structuredClone(g)
        play(next, i, m.v)
        commit(next)
      }
    }
    arcadeBus.receive = receive
    let before = performance.now()
    const timer = setInterval(() => {
      const now = performance.now(),
        dt = (now - before) / 1000
      before = now
      if (pending.current && now - last.current > 7000) {
        pending.current = ''
        message('Room not found or already full. Check the code and retry.')
      }
      const g = current.current
      if (!g) return
      if (g.ids[0] !== me) {
        if (now - last.current > 10000) message('Waiting for the host to reconnect…')
        return
      }
      if (g.phase !== 'playing') {
        if (g.code && now - sent.current > 2000) commit({ ...g })
        return
      }
      const next = structuredClone(g)
      tick(next, dt)
      if (!g.code && now >= nextBot.current) {
        bot(next)
        nextBot.current = now + [3500, 650, 320, 3200, 850, 800, 900][g.game]
      }
      commit(
        next,
        Math.ceil(next.seconds) !== Math.ceil(g.seconds) ||
          next.phase !== g.phase ||
          next.round !== g.round ||
          !!next.pause !== !!g.pause ||
          now - sent.current > 1600
      )
    }, 150)
    return () => {
      clearInterval(timer)
      if (arcadeBus.receive === receive) arcadeBus.receive = null
    }
  }, [me, notify])
  const host = game?.ids[0] === me,
    i = game?.ids.indexOf(me) ?? 0
  function send(v: Input) {
    if (!game) return
    if (!host) {
      arcadeBus.send?.({ type: 'input', v, code: game.code, epoch: game.epoch, round: game.round })
      return
    }
    const next = structuredClone(game)
    play(next, i, v)
    commit(next)
  }
  function start(solo: boolean) {
    if (!solo && !arcadeBus.send) {
      message('Live rooms need a connected class. Solo vs Bot is available.')
      return
    }
    pending.current = ''
    message('')
    nextBot.current = performance.now() + 1300
    commit(
      createGame(
        selected,
        game?.ids ?? (solo ? [me, 'bot'] : [me]),
        game?.code ?? (solo ? '' : crypto.randomUUID().slice(0, 6).toUpperCase()),
        game ? game.board.length === 20 : big,
        (game?.epoch ?? 0) + 1
      )
    )
  }
  function join() {
    if (!arcadeBus.send) {
      message('Connect to the class playground to join.')
      return
    }
    pending.current = code
    last.current = performance.now()
    arcadeBus.send({ type: 'join', code })
    message('Joining room…')
  }
  const result = game ? winners(game) : []
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(v) => {
        if (!v) close()
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="pg-game-backdrop" />
        <Dialog.Popup
          className="pg-game-popup pg-arcade"
          onKeyDown={(e) => {
            if (e.key !== 'Escape') e.stopPropagation()
          }}
        >
          <header className="pg-game-header">
            <Gamepad2 />
            <Dialog.Title>{stations[selected]?.[0] ?? 'Game Zone'}</Dialog.Title>
            <Dialog.Close className="pg-icon" aria-label="Close arcade">
              <X size={18} />
            </Dialog.Close>
          </header>
          <small>
            {stats.xp} session XP · {stats.wins} wins {game?.code && ` · Room ${game.code}`}
          </small>
          {!game && (
            <>
              {selected === -2 ? (
                <>
                  <button className="pg-button pg-primary" onClick={travel}>
                    {inside ? 'Exit to Courtyard' : 'Walk Inside Arcade'}
                  </button>
                  <button className="pg-button" onClick={() => select(-1)}>
                    Quick Game Menu
                  </button>
                </>
              ) : selected === -1 ? (
                <div className="pg-game-choices">
                  {stations.map(([title], j) => {
                    const Icon = icons[j]
                    return (
                      <button className="pg-game-choice" key={title} onClick={() => select(j)}>
                        <Icon size={20} />
                        {title}
                        <small>{capacity[j] ? `Solo or up to ${capacity[j]} players` : 'Session results'}</small>
                      </button>
                    )
                  })}
                </div>
              ) : selected === 7 ? (
                <>
                  <Trophy />
                  <h3>{stats.streak} consecutive wins</h3>
                  <p>
                    {stats.plays} matches · {contacts.filter((c) => c.online).length} classmates online ·{' '}
                    {contacts.filter((c) => c.relationship === 'friend' && c.online).length} friends online
                  </p>
                </>
              ) : (
                <>
                  {selected === 4 && (
                    <label>
                      <input type="checkbox" checked={big} onChange={(e) => setBig(e.target.checked)} /> 4 × 5 board
                    </label>
                  )}
                  <button className="pg-button pg-primary" onClick={() => start(true)}>
                    Solo vs Bot
                  </button>
                  <button className="pg-button" onClick={() => start(false)}>
                    Host room · {capacity[selected] === 2 ? '2' : `2–${capacity[selected]}`} players
                  </button>
                </>
              )}
              {invite && <p>Friend invite · {invite}</p>}
              <form
                className="pg-row"
                onSubmit={(e) => {
                  e.preventDefault()
                  join()
                }}
              >
                <input
                  aria-label="Room code"
                  placeholder="Room code"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                />
                <button disabled={!/^[A-F0-9]{6}$/.test(code)} className="pg-button">
                  Join
                </button>
              </form>
            </>
          )}
          {game && (
            <>
              <div className="pg-row">
                {game.ids.map((id, j) => (
                  <strong key={id}>
                    {game.game === 3 ? (j % 2 ? 'B · ' : 'A · ') : ''}
                    {name(id)} {game.score[j]}
                  </strong>
                ))}
              </div>
              {game.phase === 'waiting' ? (
                host ? (
                  <>
                    <p>Share the code above or invite a friend.</p>
                    {contacts
                      .filter((c) => c.online && c.relationship === 'friend' && !game.ids.includes(c.id))
                      .map((c) => (
                        <button
                          key={c.id}
                          className="pg-button"
                          onClick={() => {
                            arcadeBus.send?.({ type: 'invite', to: c.id, code: game.code })
                            message('Invite sent.')
                          }}
                        >
                          Invite {c.name}
                        </button>
                      ))}
                    <button className="pg-button pg-primary" disabled={game.ids.length < 2} onClick={() => start(false)}>
                      Start match
                    </button>
                  </>
                ) : (
                  <p>Waiting for the host to start…</p>
                )
              ) : game.phase === 'playing' ? (
                <>
                  <small>{Math.ceil(game.seconds)} seconds left</small>
                  <ArcadePlay key={`${game.epoch}:${game.round}`} g={game} i={i} send={send} />
                </>
              ) : (
                <>
                  <h3>
                    {result.length
                      ? result.map((j) => name(game.ids[j])).join(' & ') + (result.includes(i) ? ' · Victory!' : ' won')
                      : 'Draw'}
                  </h3>
                  {game.game === 2 &&
                    [...game.ids.keys()]
                      .sort((a, b) => game.score[b] - game.score[a] || game.finish.indexOf(a) - game.finish.indexOf(b))
                      .map((j, k) => (
                        <p key={j}>
                          {k + 1}. {name(game.ids[j])} · {game.steps[j]} characters
                        </p>
                      ))}
                  {host ? (
                    <button className="pg-button pg-primary" onClick={() => start(!game.code)}>
                      Rematch
                    </button>
                  ) : (
                    <p>Waiting for a rematch…</p>
                  )}
                </>
              )}
            </>
          )}
          {hint && <p role="status">{hint}</p>}
          {selected >= 0 && (
            <button
              className="pg-button"
              onClick={() => {
                leave()
                select(-1)
              }}
            >
              Back to arcade menu
            </button>
          )}
          <button className="pg-text-button" onClick={close}>
            Back to {inside ? 'arcade cabinet' : 'courtyard'}
          </button>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
