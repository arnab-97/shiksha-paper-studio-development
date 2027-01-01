'use client'

import dynamic from 'next/dynamic'
import { Compass, Gamepad2, Keyboard, LockKeyhole, SlidersHorizontal, Sparkles } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { clearAt, gameDoor, slots } from '@/lib/playground/collision'
import { demoProfile, LocalDemoPlaygroundProvider, SupabasePlaygroundProvider } from '@/lib/playground/provider'
import { controls, setWorld, usePlaygroundStore, worldFrame } from '@/lib/playground/store'
import { distance, emptySnapshot, genders, playerFromProfile, type Action, type Gate, type PetId, type Profile } from '@/lib/playground/types'
import { PlaygroundLocked } from './PlaygroundLocked'
import { PlaygroundHUD, type Panel } from './PlaygroundHUD'
import { GameZoneModal } from './GameZoneModal'

const Scene = dynamic(() => import('./PlaygroundScene').then(async ({ default: Canvas, SceneBoundary }) => {
  function LazyScene({ profile, fallback }: { profile: Profile; fallback: React.ReactNode }) {
    const [supported] = useState(() => {
      const context = document.createElement('canvas').getContext('webgl2')
      context?.getExtension('WEBGL_lose_context')?.loseContext()
      return Boolean(context)
    })
    return <SceneBoundary fallback={fallback}>{supported ? <Canvas profile={profile} fallback={null} /> : fallback}</SceneBoundary>
  }
  return LazyScene
}), { ssr: false, loading: () => <div className="pg-loading"><Compass size={22} /><p>Opening the courtyard…</p></div> })

function Fallback({ onEnable }: { onEnable: () => void }) {
  useEffect(onEnable, [onEnable])
  return <div className="pg-loading pg-no-webgl"><Compass size={22} /><strong>Courtyard view</strong><p>3D isn&apos;t available in this browser. You can still move, chat and play with the courtyard controls.</p></div>
}

function Session({ profile, demo, locked }: { profile: Profile; demo: boolean; locked: (gate?: Gate) => void }) {
  const [panel, setPanel] = useState<Panel>(null), [message, notice] = useState(''), [invitedCode, setInvitedCode] = useState(''), [fallback, setFallback] = useState(false)
  const [connected, setConnected] = useState(false)
  const myRequests = usePlaygroundStore(s => s.world.groups.find(group => group.adminId === profile.userId)?.requests.length ?? 0)
  const provider = useMemo(() => demo ? new LocalDemoPlaygroundProvider(profile) : new SupabasePlaygroundProvider(), [demo, profile])
  const enableFallback = useCallback(() => setFallback(true), [])
  useEffect(() => {
    worldFrame.local = playerFromProfile(profile)
    worldFrame.send = player => provider.move(player)
    const disconnect = provider.connect(world => {
      if (!worldFrame.local) return
      const mine = world.players.find(player => player.userId === profile.userId)
      if (mine && (mine.seatedGroupId !== worldFrame.local.seatedGroupId || mine.seatedGroupId)) worldFrame.local = { ...mine, position: [...mine.position] }
      setWorld(world); setConnected(true)
      if (fallback) {
        const position = worldFrame.local.position
        const nearby = world.players.filter(player => player.userId !== profile.userId && distance(position, player.position) <= 8).length
        usePlaygroundStore.setState(state => state.nearby === nearby ? state : { nearby })
      }
    }, locked, notice)
    return () => { disconnect(); worldFrame.local = null; worldFrame.send = null; setWorld(emptySnapshot); usePlaygroundStore.setState({ nearby: 0, prompt: '', marker: null }) }
  }, [provider, profile, locked, fallback])
  useEffect(() => { controls.blocked = panel === 'games'; return () => { controls.blocked = false } }, [panel])
  useEffect(() => { if (!myRequests) return; notice(`${myRequests} ${myRequests === 1 ? 'classmate wants' : 'classmates want'} to join your table.`) }, [myRequests])
  useEffect(() => { if (!message) return; const timer = window.setTimeout(() => notice(''), 4800); return () => window.clearTimeout(timer) }, [message])
  const act = useCallback(async (action: Action, success?: string) => {
    if (!connected) { notice('The courtyard is still connecting.'); return false }
    try { await provider.action(action); if (success) notice(success); return true }
    catch (error) { notice(error instanceof Error ? error.message : 'Please try again.'); return false }
  }, [provider, connected])
  const interact = useCallback(() => {
    const player = worldFrame.local
    if (!player) return
    if (distance(player.position, gameDoor) <= 3) { setInvitedCode(''); setPanel('games'); return }
    const group = usePlaygroundStore.getState().world.groups.find(group => distance(player.position, slots[group.slot]) < 5)
    if (group) { if (group.members.some(member => member.id === profile.userId)) void act({ kind: 'seat', groupId: group.id }); else void act({ kind: 'requestGroup', groupId: group.id }, 'Join request sent to the host.'); return }
    const peer = [...worldFrame.remotes.values()].find(person => person.userId !== profile.userId && distance(player.position, person.position) < 3)
    if (peer) { player.animState = 'wave'; notice(`You waved to ${peer.displayName.split(' ')[0]}.`); window.setTimeout(() => { if (worldFrame.local?.animState === 'wave') worldFrame.local.animState = 'idle' }, 1250) }
  }, [act, profile.userId])
  const step = useCallback((dx: number, dz: number) => {
    const player = worldFrame.local
    if (!player || panel === 'games' || player.seatedGroupId) return
    const groups = usePlaygroundStore.getState().world.groups
    const x = player.position[0] + dx, z = player.position[2] + dz
    if (!clearAt(x, z, groups)) return
    player.position = [x, 0, z]; player.rotationY = Math.atan2(dx, dz); player.animState = 'walk'; provider.move(player)
    const nearby = [...worldFrame.remotes.values()].filter(peer => peer.userId !== profile.userId && distance(player.position, peer.position) <= 8).length
    const table = groups.find(group => distance(player.position, slots[group.slot]) < 5)
    const prompt = distance(player.position, gameDoor) < 3 ? 'Enter Game Zone' : table ? `Visit ${table.name}` : ''
    usePlaygroundStore.setState({ nearby, prompt })
  }, [panel, provider, profile.userId])
  useEffect(() => {
    const movement = new Set(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright','shift',' '])
    const down = (event: KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229 || event.altKey || event.ctrlKey || event.metaKey || panel === 'games' || (event.target instanceof Element && event.target.closest('input, textarea, select, button, a, [contenteditable], summary'))) return
      const key = event.key.toLowerCase()
      if (movement.has(key) || key === 'e' || key === 'enter') event.preventDefault()
      if (key === 'enter' && !event.repeat) { setPanel('chat'); return }
      if (key === 'e' && !event.repeat) { interact(); return }
      if (key === 'escape') setPanel(null)
      if (fallback && movement.has(key)) {
        if (['w','arrowup'].includes(key)) step(0, -1)
        if (['a','arrowleft'].includes(key)) step(-1, 0)
        if (['s','arrowdown'].includes(key)) step(0, 1)
        if (['d','arrowright'].includes(key)) step(1, 0)
      }
      if (key === ' ' && !event.repeat) { const groupId = worldFrame.local?.seatedGroupId; if (groupId) void act({ kind: 'stand', groupId }); else controls.jump = true }
      if (movement.has(key)) controls.keys.add(key)
    }
    const up = (event: KeyboardEvent) => controls.keys.delete(event.key.toLowerCase())
    const clear = () => { controls.keys.clear(); controls.jump = false }
    const fallbackStep = (event: Event) => { const [x, z] = (event as CustomEvent<[number, number]>).detail; step(x, z) }
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('blur', clear); window.addEventListener('pg-step', fallbackStep)
    return () => { clear(); window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', clear); window.removeEventListener('pg-step', fallbackStep) }
  }, [act, fallback, interact, panel, step])
  return <>
    <div className="pg-stage" data-fallback={fallback || undefined} aria-label="3D Playground courtyard">
      <Scene profile={profile} fallback={<Fallback onEnable={enableFallback} />} />
      <PlaygroundHUD profile={profile} panel={panel} setPanel={value => { setInvitedCode(''); setPanel(value) }} action={act} interact={interact} join={code => { setInvitedCode(code); setPanel('games') }} fallback={fallback} />
      {message && <p className="pg-toast" role="status">{message}</p>}
    </div>
    <div className="pg-stage-foot"><span><Keyboard size={15} /> <kbd>WASD</kbd> Move <kbd>Shift</kbd> Run <kbd>Space</kbd> Jump <kbd>E</kbd> Interact</span><span><Sparkles size={15} /> {demo ? 'Demo classmates' : 'Classmates only'}</span></div>
    <GameZoneModal open={panel === 'games'} close={() => { setPanel(null); setInvitedCode('') }} me={profile.userId} action={act} invitedCode={invitedCode} />
  </>
}

export function PlaygroundClient({ profile, initialGate, demo }: { profile: Profile | null; initialGate: Gate | null; demo: boolean }) {
  const router = useRouter(), [revoked, setRevoked] = useState<Gate | null | undefined>(undefined)
  const [exam, setExam] = useState(false), [closed, setClosed] = useState(false), [sprint, setSprint] = useState(true)
  const [gender, setGender] = useState(demoProfile.gender), [petId, setPet] = useState<PetId>('fox')
  const sampleProfile = useMemo(() => ({ ...demoProfile, gender, petId }), [gender, petId])
  const [checkTime, setCheckTime] = useState('')
  const demoGate: Gate = { active: true, allowed: !exam && sprint, sprintComplete: sprint, checkedAt: '', exams: exam ? [{ id: 'demo-exam', title: 'Class 7 Science · Unit assessment', endsAt: checkTime || null }] : [] }
  const gate = demo ? demoGate : revoked === undefined ? initialGate : revoked
  const chosen = demo ? sampleProfile : profile
  const locked = useCallback((value?: Gate) => { setRevoked(value ?? null) }, [])
  const retry = () => { setRevoked(undefined); router.refresh() }
  return <>
    <div className="pg-toolbar"><span className="pg-mode"><Gamepad2 size={16} /> {demo ? 'DEMO CAMPUS' : 'CLASS CAMPUS'}</span><span className="pg-access" data-open={gate?.allowed || undefined}>{gate?.allowed ? <i className="pg-live-dot" /> : <LockKeyhole size={14} />}{gate?.allowed ? 'Courtyard open' : 'Access locked'}</span>
      {demo && <details className="pg-preview"><summary><SlidersHorizontal size={15} /> Dev Preview Controls</summary><div className="pg-preview-menu">
        <label><input type="checkbox" checked={exam} onChange={event => { setCheckTime(new Date(Date.now() + 23 * 60_000).toISOString()); setExam(event.target.checked) }} /> Live pending exam</label>
        <label><input type="checkbox" checked={closed} onChange={event => setClosed(event.target.checked)} /> Closed / missed exam</label>
        {closed && <small>Closed · Mathematics unit assessment. Doesn&apos;t affect access.</small>}
        <label><input type="checkbox" checked={sprint} onChange={event => setSprint(event.target.checked)} /> Daily Sprint complete</label>
        <label className="pg-field">Avatar gender<select value={gender} onChange={event => setGender(event.target.value as Profile['gender'])}>{genders.map(item => <option key={item} value={item}>{item}</option>)}</select></label>
        <label className="pg-field">Pet species<select value={petId} onChange={event => setPet(event.target.value as PetId)}>{(['owl','dog','fox','parrot'] as const).map(item => <option key={item}>{item}</option>)}</select></label>
      </div></details>}
    </div>
    {gate?.allowed && chosen ? <Session profile={chosen} demo={demo} locked={locked} /> : <PlaygroundLocked gate={gate} retry={retry} demo={demo} />}
  </>
}
