'use client'

import dynamic from 'next/dynamic'
import { Compass, Gamepad2, Keyboard, LockKeyhole, SlidersHorizontal } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { clearAt, gameDoor, slots } from '@/lib/playground/collision'
import { demoProfile, LocalDemoPlaygroundProvider, SupabasePlaygroundProvider, type PlaygroundConnection } from '@/lib/playground/provider'
import { controls, setWorld, usePlaygroundStore, worldFrame } from '@/lib/playground/store'
import { distance, emptySnapshot, genders, playerFromProfile, type Action, type Gate, type Profile } from '@/lib/playground/types'
import { PlaygroundLocked } from './PlaygroundLocked'
import { PlaygroundHUD, type Panel } from './PlaygroundHUD'
import { GameZoneModal } from './GameZoneModal'

export type LightingMode = 'Auto IST' | 'Morning' | 'Sunset' | 'Twilight'
type SceneOptions = { profile: Profile; fallback: React.ReactNode; lighting: LightingMode; crowd: boolean }

const Scene = dynamic(() => import('./PlaygroundScene').then(async ({ default: Canvas, SceneBoundary }) => {
  function LazyScene({ profile, fallback, lighting, crowd }: SceneOptions) {
    const [supported] = useState(() => {
      const context = document.createElement('canvas').getContext('webgl2')
      context?.getExtension('WEBGL_lose_context')?.loseContext()
      return Boolean(context)
    })
    return <SceneBoundary fallback={fallback}>{supported ? <Canvas lighting={lighting} crowd={crowd} profile={profile} fallback={null} /> : fallback}</SceneBoundary>
  }
  return LazyScene
}), { ssr: false, loading: () => <div className="pg-loading"><Compass size={22} /><p>Opening the courtyard…</p></div> })

function Fallback({ onEnable }: { onEnable: () => void }) {
  useEffect(onEnable, [onEnable])
  return <div className="pg-loading pg-no-webgl"><Compass size={22} /><strong>Courtyard view</strong><p>3D isn&apos;t available in this browser. You can still move, chat and play with the courtyard controls.</p></div>
}

function Session({ profile, demo, locked, crowd }: { crowd: boolean; profile: Profile; demo: boolean; locked: (gate?: Gate) => void }) {
  const [lighting, setLighting] = useState<LightingMode>('Auto IST')
  const [panel, setPanel] = useState<Panel>(null), [message, notice] = useState(''), [invitedCode, setInvitedCode] = useState(''), [fallback, setFallback] = useState(false)
  const [connection, setConnection] = useState<PlaygroundConnection>(() => demo ? { state: 'connected', transport: 'heartbeat' } : { state: 'connecting' })
  const [attempt, retryConnection] = useState(0)
  const myRequests = usePlaygroundStore(s => s.world.groups.find(group => group.adminId === profile.userId)?.requests.length ?? 0)
  const invitation = usePlaygroundStore(s => s.world.matches.find(match => match.invited === profile.userId && match.status === 'waiting'))
  const provider = useMemo(() => demo ? new LocalDemoPlaygroundProvider(profile) : new SupabasePlaygroundProvider(), [demo, profile, attempt])
  const rangeNotice = useRef<HTMLSpanElement>(null)
  const fallbackRef = useRef(false)
  const enableFallback = useCallback(() => { fallbackRef.current = true; setFallback(true) }, [])
  const connected = connection.state === 'connected'
  const liveProfile = usePlaygroundStore(s => s.world.players.find(player => player.userId === profile.userId)) ?? profile
  useEffect(() => {
    if (!(provider instanceof SupabasePlaygroundProvider)) return
    const refresh = () => { if (document.visibilityState === 'visible') provider.refreshProfile() }
    window.addEventListener('focus', refresh)
    window.addEventListener('pageshow', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.removeEventListener('focus', refresh)
      window.removeEventListener('pageshow', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [provider])
  useEffect(() => {
    worldFrame.local = playerFromProfile(profile)
    // The current HTTP world route only accepts ±27. Keep exploration local
    // beyond that rectangle instead of repeatedly submitting invalid moves.
    worldFrame.send = player => {
      const withinRange = demo || (Math.abs(player.position[0]) <= 27 && Math.abs(player.position[2]) <= 27)
      if (rangeNotice.current) rangeNotice.current.hidden = withinRange
      if (withinRange) provider.move(player)
    }
    let firstSnapshot = true
    const disconnect = provider.connect(world => {
      if (!worldFrame.local) return
      const mine = world.players.find(player => player.userId === profile.userId)
      if (mine && (firstSnapshot || mine.seatedGroupId !== worldFrame.local.seatedGroupId || mine.seatedGroupId)) worldFrame.local = { ...mine, position: [...mine.position] }
      firstSnapshot = false
      setWorld(world, profile.userId)
      if (fallbackRef.current) {
        const position = worldFrame.local.position
        const nearby = world.players.filter(player => player.userId !== profile.userId && distance(position, player.position) <= 8).length
        usePlaygroundStore.setState(state => state.nearby === nearby ? state : { nearby })
      }
    }, locked, next => setConnection(current => {
      if (current.state === 'connected' && next.state === 'connected' && current.transport === next.transport) return current
      if (current.state === 'error' && next.state === 'error' && current.message === next.message) return current
      return next
    }))
    return () => { disconnect(); worldFrame.local = null; worldFrame.send = null; setWorld(emptySnapshot); usePlaygroundStore.setState({ nearby: 0, prompt: '', marker: null }) }
  }, [provider, profile, locked, demo])
  useEffect(() => { controls.blocked = panel === 'games' || !connected; return () => { controls.blocked = false } }, [panel, connected])
  useEffect(() => { if (!myRequests) return; notice(`${myRequests} ${myRequests === 1 ? 'classmate wants' : 'classmates want'} to join your table.`) }, [myRequests])
  useEffect(() => { if (invitation) notice('A friend invited you to a game. Open Friends to join.') }, [invitation?.id])
  useEffect(() => { if (connection.state === 'error') notice(connection.message) }, [connection])
  useEffect(() => { if (!message) return; const timer = window.setTimeout(() => notice(''), 4800); return () => window.clearTimeout(timer) }, [message])
  const act = useCallback(async (action: Action, success?: string) => {
    if (!connected) { notice(connection.state === 'error' ? connection.message : 'The courtyard is still connecting.'); return false }
    notice('')
    try { await provider.action(action); if (success) notice(success); return true }
    catch (error) { console.error('[playground/action]', action.kind, error); notice(error instanceof Error ? error.message : 'The courtyard action failed.'); return false }
  }, [provider, connected, connection])
  const interact = useCallback(() => {
    const player = worldFrame.local
    if (!player) return
    if (distance(player.position, gameDoor) <= 3) { setInvitedCode(''); setPanel('games'); return }
    const group = usePlaygroundStore.getState().world.groups.find(group => distance(player.position, slots[group.slot]) < 5)
    if (group) { if (group.members.some(member => member.id === profile.userId)) void act({ kind: 'seat', groupId: group.id }); else void act({ kind: 'requestGroup', groupId: group.id }, 'Join request sent to the host.'); return }
    const peer = [...worldFrame.remotes.values()].find(person => person.userId !== profile.userId && distance(player.position, person.position) < 3)
    if (peer) { player.animState = 'wave'; notice(`You waved to ${peer.displayName.split(' ')[0]}.`); window.setTimeout(() => { if (worldFrame.local?.animState === 'wave') worldFrame.local.animState = 'idle' }, 1250) }
  }, [act, profile.userId])
  const jump = useCallback(() => {
    const groupId = worldFrame.local?.seatedGroupId
    if (groupId) void act({ kind: 'stand', groupId }); else if (connected) controls.jump = true
  }, [act, connected])
  const step = useCallback((dx: number, dz: number) => {
    const player = worldFrame.local
    if (!player || !connected || panel === 'games' || player.seatedGroupId) return
    const groups = usePlaygroundStore.getState().world.groups
    const x = player.position[0] + dx, z = player.position[2] + dz
    if (!clearAt(x, z, groups)) return
    player.position = [x, 0, z]; player.rotationY = Math.atan2(dx, dz); player.animState = 'walk'; worldFrame.send?.(player)
    const nearby = [...worldFrame.remotes.values()].filter(peer => peer.userId !== profile.userId && distance(player.position, peer.position) <= 8).length
    const table = groups.find(group => distance(player.position, slots[group.slot]) < 5)
    const prompt = distance(player.position, gameDoor) < 3 ? 'Enter Game Zone' : table ? `Visit ${table.name}` : ''
    usePlaygroundStore.setState({ nearby, prompt })
  }, [connected, panel, provider, profile.userId])
  useEffect(() => {
    const movement = new Set(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright','shift',' '])
    const down = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && panel && panel !== 'games' && !event.isComposing) { setPanel(null); return }
      if (event.isComposing || event.keyCode === 229 || event.altKey || event.ctrlKey || event.metaKey || panel === 'games' || (event.target instanceof Element && event.target.closest('input, textarea, select, button, a, [contenteditable], summary'))) return
      const key = event.key.toLowerCase()
      if (movement.has(key) || key === 'e' || key === 'enter') event.preventDefault()
      if (key === 'enter' && !event.repeat) { setPanel('chat'); return }
      if (key === 'e' && !event.repeat) { interact(); return }
      if (fallback && movement.has(key)) {
        if (['w','arrowup'].includes(key)) step(0, -1)
        if (['a','arrowleft'].includes(key)) step(-1, 0)
        if (['s','arrowdown'].includes(key)) step(0, 1)
        if (['d','arrowright'].includes(key)) step(1, 0)
      }
      if (key === ' ' && !event.repeat) jump()
      if (movement.has(key)) controls.keys.add(key)
    }
    const up = (event: KeyboardEvent) => controls.keys.delete(event.key.toLowerCase())
    const clear = () => { controls.keys.clear(); controls.jump = controls.run = false; controls.x = controls.z = 0 }
    const fallbackStep = (event: Event) => { const [x, z] = (event as CustomEvent<[number, number]>).detail; step(x, z) }
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('blur', clear); window.addEventListener('pg-step', fallbackStep)
    return () => { clear(); window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', clear); window.removeEventListener('pg-step', fallbackStep) }
  }, [fallback, interact, jump, panel, step])
  return <>
    <div className="pg-stage" data-fallback={fallback || undefined} aria-label="3D Playground courtyard">
      <Scene lighting={lighting} crowd={crowd} profile={liveProfile} fallback={<Fallback onEnable={enableFallback} />} />
      <PlaygroundHUD lighting={lighting} setLighting={setLighting} profile={liveProfile} panel={panel} setPanel={value => { setInvitedCode(''); setPanel(value) }} action={act} interact={interact} jump={jump} join={code => { setInvitedCode(code); setPanel('games') }} fallback={fallback} connection={connection} retry={() => retryConnection(n => n + 1)} demo={demo} />
      {!demo && <span ref={rangeNotice} hidden className="pg-range-note" role="status">Outside the live area · Movement here is local only</span>}
      {message && panel !== 'games' && <p className="pg-toast" role="status">{message}</p>}
    </div>
    <div className="pg-stage-foot"><span><Keyboard size={15} aria-hidden="true" /> <kbd>WASD</kbd> Move <b aria-hidden="true">·</b> <kbd>Shift</kbd> Run <b aria-hidden="true">·</b> <kbd>Space</kbd> Jump <b aria-hidden="true">·</b> <kbd>E</kbd> Interact</span><span className="pg-stage-access"><i className="pg-live-dot" aria-hidden="true" /> {demo ? 'Demo classmates' : 'Classmates only'}</span></div>
    <GameZoneModal open={panel === 'games'} close={() => { setPanel(null); setInvitedCode('') }} me={profile.userId} action={act} invitedCode={invitedCode} clearInvite={() => setInvitedCode('')} notice={message} notify={notice} />
  </>
}

export function PlaygroundClient({ profile, initialGate, demo }: { profile: Profile | null; initialGate: Gate | null; demo: boolean }) {
  const router = useRouter(), [revoked, setRevoked] = useState<{ checkedAt?: string; gate: Gate | null } | null>(null)
  const [crowd, setCrowd] = useState(false)
  const [exam, setExam] = useState(false), [closed, setClosed] = useState(false), [sprint, setSprint] = useState(true)
  const [gender, setGender] = useState(demoProfile.gender)
  const sampleProfile = useMemo(() => ({ ...demoProfile, gender }), [gender])
  const [checkTime, setCheckTime] = useState('')
  const demoGate: Gate = { active: true, allowed: !exam && sprint, sprintComplete: sprint, checkedAt: '', exams: exam ? [{ id: 'demo-exam', title: 'Class 7 Science · Unit assessment', endsAt: checkTime || null }] : [] }
  const gate = demo ? demoGate : revoked && revoked.checkedAt === initialGate?.checkedAt ? revoked.gate : initialGate
  const chosen = demo ? sampleProfile : profile
  const checkedAt = initialGate?.checkedAt
  const locked = useCallback((value?: Gate) => { setRevoked({ checkedAt, gate: value ?? null }); router.refresh() }, [checkedAt, router])
  const retry = () => router.refresh()
  return <>
    <div className="pg-toolbar"><span className="pg-mode"><Gamepad2 size={16} /> {demo ? 'DEMO CAMPUS' : 'CLASS CAMPUS'}</span><span className="pg-access" data-open={gate?.allowed || undefined}>{gate?.allowed ? <i className="pg-live-dot" /> : <LockKeyhole size={14} />}{gate?.allowed ? 'Courtyard open' : gate ? 'Access locked' : 'Access check failed'}</span>
      {process.env.NODE_ENV === 'development' && <label className="pg-crowd"><input type="checkbox" checked={crowd} onChange={e => setCrowd(e.target.checked)} /> Spawn 20 Crowd Preview</label>}
      {demo && <details className="pg-preview"><summary><SlidersHorizontal size={15} /> Dev Preview Controls</summary><div className="pg-preview-menu">
        <label><input type="checkbox" checked={exam} onChange={event => { setCheckTime(new Date(Date.now() + 23 * 60_000).toISOString()); setExam(event.target.checked) }} /> Live pending exam</label>
        <label><input type="checkbox" checked={closed} onChange={event => setClosed(event.target.checked)} /> Closed / missed exam</label>
        {closed && <small>Closed · Mathematics unit assessment. Doesn&apos;t affect access.</small>}
        <label><input type="checkbox" checked={sprint} onChange={event => setSprint(event.target.checked)} /> Daily Sprint complete</label>
        <label className="pg-field">Avatar gender<select value={gender} onChange={event => setGender(event.target.value as Profile['gender'])}>{genders.map(item => <option key={item} value={item}>{item}</option>)}</select></label>
      </div></details>}
    </div>
    {gate?.allowed && chosen ? <Session crowd={crowd} profile={chosen} demo={demo} locked={locked} /> : <PlaygroundLocked gate={gate} retry={retry} demo={demo} />}
  </>
}
