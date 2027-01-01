'use client'

import { Dialog } from '@base-ui/react/dialog'
import { ArrowLeft, Gamepad2, Grid3X3, Sparkles, Timer, X, Zap } from 'lucide-react'
import { useEffect, useState } from 'react'
import { botMove, finishQuiz, playMatch, questions, startMatch } from '@/lib/playground/games'
import { usePlaygroundStore } from '@/lib/playground/store'
import type { GameKind, Match } from '@/lib/playground/types'
import type { DoAction } from './PlaygroundHUD'

function soloMatch(kind: GameKind, me: string) {
  return startMatch({ id: 'solo', kind, host: me, guest: null, invited: null, code: '', board: [], turns: 0, status: 'waiting', winner: null, scores: [0, 0], progress: [0, 0], deadline: 0, streak: 0 }, 'bot', Date.now())
}

export function GameZoneModal({ open, close, me, action, invitedCode }: { open: boolean; close: () => void; me: string; action: DoAction; invitedCode: string }) {
  const friends = usePlaygroundStore(s => s.world.contacts), matches = usePlaygroundStore(s => s.world.matches)
  const [mode, setMode] = useState<'solo' | 'online'>('solo'), [kind, setKind] = useState<GameKind>('arena'), [solo, setSolo] = useState<Match | null>(null), [code, setCode] = useState(''), [friend, setFriend] = useState(''), [now, setNow] = useState(Date.now), [busy, setBusy] = useState(false)
  const live = matches.find(match => match.host === me || match.guest === me)
  const showOnline = mode === 'online' || Boolean(invitedCode)
  const match = showOnline ? live : solo, side = match?.host === me ? 0 : 1
  const expiry = match ? Math.max(0, Math.ceil((match.deadline - now) / 1000)) : null
  useEffect(() => { if (!open) return; const timer = window.setInterval(() => setNow(Date.now()), 300); return () => window.clearInterval(timer) }, [open])
  useEffect(() => {
    if (!solo || solo.status !== 'active') return
    if (solo.kind === 'arena' && solo.turns % 2 === 0) return
    if (solo.kind === 'quiz' && solo.progress[1] >= questions.length && Date.now() < solo.deadline) return
    const timer = window.setTimeout(() => setSolo(current => {
      if (!current || current.status !== 'active') return current
      if (current.kind === 'quiz' && Date.now() >= current.deadline) return finishQuiz(current)
      return playMatch(current, 'bot', current.kind === 'arena' ? botMove(current.board) : [1, 3, 2, 3, 1][current.progress[1]], Date.now())
    }), solo.kind === 'arena' ? 420 : 2600)
    return () => window.clearTimeout(timer)
  }, [solo])
  useEffect(() => { if (solo?.kind === 'quiz' && solo.status === 'active' && now >= solo.deadline) setSolo(finishQuiz(solo)) }, [now, solo])
  async function play(value: number) {
    if (!match || busy) return
    if (!showOnline) { setSolo(playMatch(match, me, value, Date.now())); return }
    setBusy(true); await action({ kind: 'playMatch', matchId: match.id, value }); setBusy(false)
  }
  const question = match?.kind === 'quiz' ? questions[match.progress[side]] : null
  const room = invitedCode || code
  return <Dialog.Root open={open} onOpenChange={value => { if (!value) close() }}>
    <Dialog.Portal><Dialog.Backdrop className="pg-game-backdrop" /><Dialog.Popup className="pg-game-popup">
      <header className="pg-game-header"><div className="pg-game-icon"><Gamepad2 size={24} /></div><div><p className="pg-eyebrow">COURTYARD ARCADE</p><Dialog.Title>Game Zone</Dialog.Title></div><Dialog.Close className="pg-icon" aria-label="Close Game Zone"><X size={18} /></Dialog.Close></header>
      <Dialog.Description className="pg-muted">Play a quick round solo or invite a classmate.</Dialog.Description>
      <div className="pg-tabs"><button aria-pressed={!showOnline} onClick={() => setMode('solo')}>Solo vs Bot</button><button aria-pressed={showOnline} onClick={() => setMode('online')}>Multiplayer</button></div>
      {!match && <><div className="pg-game-choices"><button className="pg-game-choice" aria-pressed={kind === 'arena'} onClick={() => setKind('arena')}><Grid3X3 size={20} /><strong>Tic-Tac-Toe Arena</strong><small>Get three in a row</small></button><button className="pg-game-choice" aria-pressed={kind === 'quiz'} onClick={() => setKind('quiz')}><Zap size={20} /><strong>Brain Sprint Duel</strong><small>Five questions, one minute</small></button></div>
        {!showOnline ? <button className="pg-button pg-primary" onClick={() => setSolo(soloMatch(kind, me))}>Start solo round</button> : <>
          <label className="pg-field">Invite an online friend<select value={friend} onChange={e => setFriend(e.target.value)}><option value="">Anyone with room code</option>{friends.filter(person => person.online && person.relationship === 'friend').map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label>
          <button className="pg-button pg-primary" onClick={() => void action({ kind: 'createMatch', game: kind, target: friend || null }, friend ? 'Game invite sent.' : 'Room created.')}>{friend ? 'Send invitation' : 'Host room'}</button>
          <form className="pg-row" onSubmit={e => { e.preventDefault(); if (/^[A-F0-9]{8}$/.test(room)) void action({ kind: 'joinMatch', code: room }, 'Joined the match.') }}><label className="pg-field">Room code<input placeholder="8-character code" maxLength={8} value={room} readOnly={Boolean(invitedCode)} onChange={e => setCode(e.target.value.toUpperCase().trim())} /></label><button className="pg-button" disabled={!/^[A-F0-9]{8}$/.test(room)}>{invitedCode ? 'Accept invite' : 'Join room'}</button></form>
        </>}
      </>}
      {match && <>
        <div className="pg-row pg-score"><strong>{match.kind === 'arena' ? 'Tic-Tac-Toe Arena' : 'Brain Sprint Duel'}</strong>{match.kind === 'quiz' && match.status === 'active' && <span><Timer size={16} /> {expiry}s</span>}</div>
        {match.status === 'waiting' ? <div className="pg-game-message"><p>Waiting for another player</p><strong>Room code: <code>{match.code}</code></strong></div> : <>
          {match.kind === 'arena' ? <><p className="pg-muted">{match.status === 'active' ? match.turns % 2 === side ? 'Your turn' : 'Opponent’s turn' : 'Round finished'} · You play {side === 0 ? 'X' : 'O'}</p><div className="pg-board" aria-label="Tic-tac-toe board">{match.board.map((cell, i) => <button key={i} aria-label={`Cell ${i + 1}: ${cell === 1 ? 'X' : cell === 2 ? 'O' : 'empty'}`} disabled={busy || Boolean(cell) || match.status !== 'active' || match.turns % 2 !== side} onClick={() => void play(i)}>{cell === 1 ? 'X' : cell === 2 ? 'O' : ''}</button>)}</div></> : <>
            <div className="pg-row pg-race"><strong>You: {match.scores[side]}/5</strong><strong>Opponent: {match.scores[1 - side]}/5</strong></div>
            {match.status === 'active' && (question ? <><p>Question {match.progress[side] + 1} / 5</p><h3>{question.prompt}</h3><div className="pg-answers">{question.options.map((answer, i) => <button className="pg-button" key={answer} disabled={busy || expiry === 0} onClick={() => void play(i)}>{answer}</button>)}</div></> : <p className="pg-muted">Waiting for your opponent to finish.</p>)}
          </>}
          {match.status === 'done' && <div className="pg-game-message"><Sparkles size={18} /><strong>{match.winner === 0 ? 'Draw!' : match.winner === side + 1 ? 'You won!' : 'Good game!'}</strong><small>{match.streak ? `${match.streak} decisive rounds in a row · ` : ''}Friendly round · No XP or stars awarded</small><button className="pg-button pg-primary" onClick={() => { if (showOnline) void action({ kind: 'rematch', matchId: match.id }); else setSolo(soloMatch(match.kind, me)) }}>Rematch</button></div>}
        </>}
        <button className="pg-text-button" onClick={() => { if (showOnline) void action({ kind: 'leaveMatch', matchId: match.id }); else setSolo(null) }}><ArrowLeft size={14} /> Back to game selection</button>
      </>}
    </Dialog.Popup></Dialog.Portal>
  </Dialog.Root>
}
