'use client'

import { StyleDrawer, type StyleControls } from './StyleDrawer'
import { Shirt, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, CircleAlert, Compass, Gamepad2, Hand, MessageCircle, Navigation, Sun, Plus, Send, Users, X } from 'lucide-react'
import { buddies } from '@/app/student/pip-buddies'
import { CampusMinimap } from './CampusMinimap'
import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from 'react'
import type { PlaygroundConnection } from '@/lib/playground/provider'
import { controls, usePlaygroundStore, worldFrame } from '@/lib/playground/store'
import { distance, maskMessage, type Action, type CampusGroup, type Profile } from '@/lib/playground/types'

import type { LightingMode } from './PlaygroundClient'

export type Panel = 'style' | 'friends' | 'chat' | 'groups' | 'games' | null
export type DoAction = (action: Action, success?: string) => Promise<boolean>
const initialPosition = { x: 0, y: 0 }

function Thumbstick({ interact, jump }: { interact: () => void; jump: () => void }) {
  const pointer = useRef<number | null>(null), [point, setPoint] = useState(initialPosition)
  function translate(event: PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    const x = (event.clientX - rect.left - rect.width / 2) / 25, y = (event.clientY - rect.top - rect.height / 2) / 25
    const clamp = Math.max(1, Math.hypot(x, y)); controls.x = x / clamp; controls.z = y / clamp; setPoint({ x: controls.x, y: controls.z })
  }
  return <div className="pg-touch">
    <div className="pg-stick" aria-hidden="true" onPointerDown={e => { pointer.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); translate(e) }} onPointerMove={e => { if (pointer.current === e.pointerId) translate(e) }} onLostPointerCapture={() => { pointer.current = null; controls.x = controls.z = 0; setPoint(initialPosition) }}><i style={{ transform: `translate(${point.x * 25}px, ${point.y * 25}px)` }} /></div>
    <button className="pg-button" onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); controls.run = true }} onLostPointerCapture={() => { controls.run = false }} onKeyDown={e => { if (e.key === ' ' || e.key === 'Enter') controls.run = true }} onKeyUp={() => { controls.run = false }} onBlur={() => { controls.run = false }}>Run</button>
    <button className="pg-button" onClick={jump}>Jump</button>
    <button className="pg-button pg-primary" onClick={interact}>Interact</button>
  </div>
}

function Friends({ action, openGame }: { action: DoAction; openGame: (code: string) => void }) {
  const contacts = usePlaygroundStore(s => s.world.contacts), players = usePlaygroundStore(s => s.world.players), matches = usePlaygroundStore(s => s.world.matches), marker = usePlaygroundStore(s => s.marker)
  const [search, setSearch] = useState(''), [sample, updateSample] = useState(0)
  useEffect(() => { const timer = window.setInterval(() => updateSample(t => t + 1), 1000); return () => window.clearInterval(timer) }, [])
  const query = search.toLowerCase().trim(), filtered = contacts.filter(person => person.name.toLowerCase().includes(query))
  return <>
    <label className="pg-field">Find classmates<input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by name" /></label>
    {matches.filter(match => match.invited === worldFrame.local?.userId && match.status === 'waiting').map(match => <button className="pg-button pg-primary" key={match.id} onClick={() => openGame(match.code)}>Accept game invite · {match.kind === 'quiz' ? 'Quiz' : 'Arena'}</button>)}
    {([true, false] as const).map(active => <section key={String(active)} className="pg-contacts"><h3>{active ? 'In 3D Playground' : 'Elsewhere / Offline'}</h3>
      {filtered.filter(person => person.online === active).map(person => {
        const peer = worldFrame.remotes.get(person.id) ?? players.find(p => p.userId === person.id)
        const meters = sample >= 0 && peer && worldFrame.local ? Math.round(distance(peer.position, worldFrame.local.position)) : null
        return <article className="pg-contact" key={person.id}><div className="pg-initials" aria-hidden="true">{person.name.split(' ').map(word => word[0]).slice(0, 2).join('')}</div><div className="pg-contact-name"><strong>{person.name}</strong>{active&&<small className="pg-zone">{peer?.zone==='game_zone'?'Inside Game Zone':'In Courtyard'}</small>}{active&&peer?.zone==='game_zone'&&worldFrame.local?.zone!=='game_zone'&&<button className="pg-text-button" onClick={()=>openGame('inside')}>Join Inside</button>}<small>{active ? (peer?.zone??'courtyard')===(worldFrame.local?.zone??'courtyard')?`${meters ?? '—'} m away`:'' : 'Offline'}{person.relationship === 'friend' ? ' · Friend' : ''}</small></div>
          {active && <button className="pg-icon" title="Mark position" aria-label={`Mark ${person.name} on the courtyard`} aria-pressed={marker === person.id} onClick={() => usePlaygroundStore.setState({ marker: marker === person.id ? null : person.id })}><Navigation size={16} /></button>}
          <div className="pg-contact-actions">
            {person.relationship === 'incoming' ? <><button className="pg-button pg-primary" onClick={() => void action({ kind: 'friendAccept', target: person.id }, 'Friend added.')}>Accept</button><button className="pg-button" onClick={() => void action({ kind: 'friendDecline', target: person.id })}>Decline</button></> : person.relationship === 'classmate' ? <button className="pg-button" onClick={() => void action({ kind: 'friendRequest', target: person.id }, 'Friend request sent.')}>Add friend</button> : person.relationship === 'outgoing' ? <small>Request sent</small> : null}
            <button className="pg-text-button" onClick={() => void action({ kind: 'mute', target: person.id }, person.muted ? 'Player unmuted.' : 'Player muted.')}>{person.muted ? 'Unmute' : 'Mute'}</button><button className="pg-text-button" onClick={() => void action({ kind: 'report', target: person.id }, 'Report saved.')}>Report</button>
          </div>
        </article>
      })}
      {!filtered.some(person => person.online === active) && <p className="pg-muted">No classmates to show.</p>}
    </section>)}
  </>
}

function Chat({ profile, action }: { profile: Profile; action: DoAction }) {
  const count = usePlaygroundStore(s => s.nearby), groups = usePlaygroundStore(s => s.world.groups), messages = usePlaygroundStore(s => s.world.messages)
  const [mode, setMode] = useState<'nearby' | 'group'>('nearby'), [text, setText] = useState(''), [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const group = groups.find(group => group.members.some(member => member.id === profile.userId))
  const groupId = mode === 'group' ? group?.id ?? null : null
  const disabled = mode === 'group' ? !group : count === 0
  useEffect(() => { input.current?.focus(); return () => { controls.chatFocus = false } }, [])
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!text.trim() || disabled || busy) return
    setBusy(true)
    if (await action({ kind: 'chat', text: maskMessage(text.trim()), groupId })) setText('')
    setBusy(false); input.current?.focus()
  }
  return <><div className="pg-tabs"><button aria-pressed={mode === 'nearby'} onClick={() => setMode('nearby')}>Nearby Chat</button>{group && <button aria-pressed={mode === 'group'} onClick={() => setMode('group')}>Group Chat</button>}</div>
    <p className="pg-muted">{groupId ? `Private to ${group?.name} members.` : `${count} ${count === 1 ? 'player' : 'players'} within 8 m`}</p>
    <ul className="pg-message-list" aria-label="Chat messages" aria-live="polite">{messages.filter(row => row.groupId === groupId).slice(0, 15).reverse().map(row => <li key={row.id}><strong>{row.senderId === profile.userId ? 'You' : row.name}</strong><p>{row.body}</p></li>)}</ul>
    <form className="pg-chat-form" onSubmit={submit}><input ref={input} aria-label="Message" placeholder={disabled ? 'Move closer to someone' : 'Write a message…'} maxLength={200} value={text} disabled={disabled} onFocus={() => { controls.chatFocus = !groupId }} onBlur={() => { controls.chatFocus = false }} onChange={e => setText(e.target.value)} /><button className="pg-icon pg-primary" aria-label="Send message" disabled={disabled || busy || !text.trim()}><Send size={16} /></button></form>
  </>
}

function Groups({ me, action }: { me: string; action: DoAction }) {
  const groups = usePlaygroundStore(s => s.world.groups)
  const [form, setForm] = useState(false), [name, setName] = useState(''), [topic, setTopic] = useState(''), [seats, setSeats] = useState(4), [busy, setBusy] = useState(false)
  const own = groups.find(group => group.adminId === me), member = groups.find(group => group.members.some(person => person.id === me))
  const info = (group: CampusGroup) => <><strong>{group.name}</strong><small>{group.topic || 'Open topic'} · {group.members.length}/{group.seats} members</small></>
  async function create(event: FormEvent) {
    event.preventDefault(); setBusy(true)
    if (await action({ kind: 'createGroup', name: name.trim(), topic: topic.trim(), seats }, 'Your table is ready.')) setForm(false)
    setBusy(false)
  }
  return <>
    {!member && !form && <button className="pg-button pg-primary" onClick={() => setForm(true)}><Plus size={16} /> Create group</button>}
    {form && !member && <form className="pg-form" onSubmit={create}><label className="pg-field">Group name<input required minLength={2} maxLength={32} value={name} onChange={e => setName(e.target.value)} /></label><label className="pg-field">Topic (optional)<input maxLength={45} value={topic} onChange={e => setTopic(e.target.value)} /></label><label className="pg-field">Seats<select value={seats} onChange={e => setSeats(Number(e.target.value))}>{[4, 5, 6].map(n => <option key={n}>{n}</option>)}</select></label><button className="pg-button pg-primary" disabled={busy}>Place table</button></form>}
    {member && <article className="pg-group-summary">{info(member)}{own && <small>You host this table. Manage members and requests below.</small>}<div className="pg-row"><button className="pg-button" onClick={() => void action({ kind: 'stand', groupId: member.id })}>Leave seat</button>{!own && <button className="pg-button" onClick={() => void action({ kind: 'leaveGroup', groupId: member.id })}>Leave group</button>}{own && <button className="pg-button" onClick={() => void action({ kind: 'disbandGroup', groupId: own.id }, 'Group disbanded.')}>Disband</button>}</div></article>}
    {own && <section className="pg-contacts"><h3>Join requests · {own.requests.length}</h3>{own.requests.map(request => <div className="pg-group-summary" key={request.id}><strong>{request.name}</strong><div className="pg-row"><button className="pg-button pg-primary" onClick={() => void action({ kind: 'approveGroup', groupId: own.id, target: request.id }, 'Student joined the table.')}>Accept</button><button className="pg-button" onClick={() => void action({ kind: 'declineGroup', groupId: own.id, target: request.id })}>Decline</button></div></div>)}{!own.requests.length && <p className="pg-muted">No pending requests.</p>}{own.members.filter(person => person.id !== me).map(person => <div className="pg-row" key={person.id}><span>{person.name}</span><button className="pg-text-button" onClick={() => void action({ kind: 'kick', groupId: own.id, target: person.id })}>Remove</button></div>)}</section>}
    <section className="pg-contacts"><h3>Courtyard tables</h3>{groups.filter(group => group.id !== member?.id).map(group => <div className="pg-group-summary" key={group.id}>{info(group)}<button className="pg-button" disabled={group.requested || Boolean(member) || group.members.length >= group.seats} onClick={() => void action({ kind: 'requestGroup', groupId: group.id, fromDrawer: true }, 'Join request sent to the host.')}>{group.requested ? 'Request sent' : 'Request to join'}</button></div>)}{!groups.length && <p className="pg-muted">No tables yet.</p>}</section>
  </>
}

export function PlaygroundHUD({ stylePrefs, changeStyle, emote, lighting, setLighting, profile, panel, setPanel, action, interact, jump, join, fallback, connection, retry, demo }: StyleControls & { lighting: LightingMode; setLighting: (value: LightingMode) => void; profile: Profile; panel: Panel; setPanel: (panel: Panel) => void; action: DoAction; interact: () => void; jump: () => void; join: (code: string) => void; fallback: boolean; connection: PlaygroundConnection; retry: () => void; demo: boolean }) {
  const prompt = usePlaygroundStore(s => s.prompt)
  const online = usePlaygroundStore(s => 1 + s.world.players.filter(player => player.userId !== profile.userId).length)
  const group = usePlaygroundStore(s => s.world.groups.find(group => group.adminId === profile.userId)), contacts = usePlaygroundStore(s => s.world.contacts)
  const invites = usePlaygroundStore(s => s.world.matches.filter(match => match.invited === profile.userId && match.status === 'waiting').length)
  const [chatReadAt, setChatReadAt] = useState(() => Date.now())
  const unread = usePlaygroundStore(s => s.world.messages.filter(message => message.senderId !== profile.userId && message.sentAt > chatReadAt).length)
  const friendsAlerts = invites + contacts.filter(person => person.relationship === 'incoming').length
  const friendsOnline = contacts.filter(person => person.relationship === 'friend' && person.online).length
  const status = connection.state === 'connected' ? 'Connected' : connection.state === 'error' ? 'Reconnecting' : 'Connecting'
  useEffect(() => { if (panel === 'chat') return () => setChatReadAt(Date.now()) }, [panel])
  const inside=usePlaygroundStore(s=>s.zone==='game_zone')
  const waiting=!demo&&(connection.state!=='connected'||connection.transport!=='realtime')
  const [slow,setSlow]=useState(false)
  useEffect(()=>{if(!waiting){setSlow(false);return}const id=setTimeout(()=>setSlow(true),3000);return()=>clearTimeout(id)},[waiting])
  const toggle = (next: Panel) => setPanel(next === panel ? null : next)
  return <>
    <div className="pg-scene-top">
      <div className="pg-courtyard-chip pg-overlay-chip">
        <span className="pg-scene-name"><Compass size={15} aria-hidden="true" /> {inside?'Game Zone':'The Courtyard'}</span>{waiting&&slow&&<small role="status"><i className="pg-live-dot"/> Reconnecting…</small>}
        <span className="pg-online" data-connected={connection.state === 'connected'} title={connection.state === 'connected' && connection.transport === 'heartbeat' && !demo ? 'Connected via signed-in heartbeat' : status} role="status">
          <i className="pg-live-dot" aria-hidden="true" /><span className="sr-only">{status}. </span>{online} <span className="pg-full-copy">online</span>
        </span>
        <span className="pg-online"><Users size={13} /> <span className="pg-full-copy">Friends:</span> {friendsOnline}</span>
        {profile.petType && profile.petNickname && <span className="pg-buddy-chip" title={`${buddies[profile.petType].animal} · Saved Study Desk buddy`}><span aria-hidden="true">{{ fox: '🦊', owl: '🦉', rabbit: '🐇', otter: '🦦', puppy: '🐶' }[profile.petType]}</span><span className="sr-only">Buddy: </span><span>{profile.petNickname}</span></span>}
        <label className="pg-time"><Sun size={14} /><select aria-label="Time of day" value={lighting} onChange={e => { setLighting(e.target.value as LightingMode); e.target.blur() }}>
          {['Auto IST','Morning','Sunset','Twilight'].map(time => <option key={time}>{time}</option>)}
        </select></label>
      </div>
      <CampusMinimap />
      {connection.state === 'error' && <div className="pg-overlay-chip pg-connection-error"><CircleAlert size={15} aria-hidden="true" /><span>{connection.message}</span><button className="pg-button" type="button" onClick={retry}>Retry</button></div>}
    </div>
    {prompt && <button disabled={prompt.startsWith('All seats occupied')} title="Interact (E)" data-leave={prompt==='Leave seat'||undefined} className="pg-interact pg-overlay-chip" onClick={e=>{e.currentTarget.blur();interact()}}><kbd>E</kbd> {prompt}</button>}
    <Thumbstick interact={interact} jump={jump} />
    {fallback && <div className="pg-fallback-move" aria-label="Movement"><button className="pg-icon" aria-label="North" onClick={() => window.dispatchEvent(new CustomEvent('pg-step', { detail: [0, -1] }))}><ArrowUp size={16} /></button><button className="pg-icon" aria-label="West" onClick={() => window.dispatchEvent(new CustomEvent('pg-step', { detail: [-1, 0] }))}><ArrowLeft size={16} /></button><button className="pg-icon" aria-label="South" onClick={() => window.dispatchEvent(new CustomEvent('pg-step', { detail: [0, 1] }))}><ArrowDown size={16} /></button><button className="pg-icon" aria-label="East" onClick={() => window.dispatchEvent(new CustomEvent('pg-step', { detail: [1, 0] }))}><ArrowRight size={16} /></button></div>}
    <div className="pg-dock" aria-label="Playground tools">
      <button title="Chat (C)" aria-pressed={panel === 'chat'} onClick={() => toggle('chat')}><MessageCircle size={17} aria-hidden="true" /> Chat {panel !== 'chat' && unread > 0 && <small aria-label={`${unread} unread messages`}>{unread}</small>}</button>
      <button title="Friends (F)" aria-pressed={panel === 'friends'} onClick={() => toggle('friends')}><Users size={17} /> Friends {friendsAlerts > 0 && <small>{friendsAlerts}</small>}</button>
      <button title="Groups (G)" aria-pressed={panel === 'groups'} onClick={() => toggle('groups')}><Hand size={17} /> {group ? 'My group' : 'Groups'} {!!group?.requests.length && <small>{group.requests.length}</small>}</button>
      <button aria-pressed={panel === 'games'} onClick={() => toggle('games')}><Gamepad2 size={17} /> Game Zone</button>
      <button className="pg-style-button" aria-label="Style & Emotes" title="Style & Emotes" aria-pressed={panel==='style'} onClick={()=>toggle('style')}><Shirt size={17}/></button>
    </div>
    {panel && panel !== 'games' && <aside className="pg-drawer" aria-label={`${panel} tools`}><header><h2>{panel === 'chat' ? 'Courtyard chat' : panel === 'friends' ? 'Friends' : panel==='style' ? 'Style & Emotes' : 'Groups'}</h2><button className="pg-icon" aria-label={`Close ${panel}`} onClick={() => setPanel(null)}><X size={18} /></button></header><div className="pg-drawer-body">{panel === 'chat' ? <Chat profile={profile} action={action} /> : panel === 'friends' ? <Friends action={action} openGame={join} /> : panel==='style' ? <StyleDrawer gender={profile.gender} stylePrefs={stylePrefs} changeStyle={changeStyle} emote={value=>{emote(value);setPanel(null)}}/> : <Groups me={profile.userId} action={action} />}</div></aside>}
  </>
}
