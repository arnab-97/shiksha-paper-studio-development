'use client'

import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Component, useEffect, useRef, type ReactNode } from 'react'
import { ACESFilmicToneMapping, MathUtils, Vector3 } from 'three'
import { isNewYearSeason } from '@/app/student/new-year-season'
import { useCampusMotion } from './useCampusMotion'
import { clearAt, gameDoor, slots, surfaceHeight } from '@/lib/playground/collision'
import { controls, usePlaygroundStore, worldFrame } from '@/lib/playground/store'
import { distance, MAX_PROXIMITY_RADIUS, type Profile } from '@/lib/playground/types'
import type { LightingMode } from './PlaygroundClient'
import { Campus } from './Campus'
import { GroupTable } from './GroupTable'
import { StudentAvatar } from './StudentAvatar'

export class SceneBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

function Drive({ id, calm }: { id: string; calm: boolean }) {
  const gl = useThree(s => s.gl)
  const ring = useRef<import('three').Mesh>(null)
  const camera = useRef({ angle: 0, pitch: .32, zoom: 10.9, initialized: false, ySpeed: 0, lastSend: 0, aim: new Vector3(0, 2.16, 10.8), aimTarget: new Vector3(), dest: new Vector3(), drag: false })
  useEffect(() => {
    const el = gl.domElement, state = camera.current
    const down = (e: PointerEvent) => { if (e.button !== 0) return; state.drag = true; el.setPointerCapture(e.pointerId) }
    const move = (e: PointerEvent) => { if (state.drag) { state.angle -= e.movementX * .006; state.pitch = Math.max(.24, Math.min(1.18, state.pitch + e.movementY * .005)) } }
    const up = () => { state.drag = false }
    const wheel = (e: WheelEvent) => { e.preventDefault(); state.zoom = Math.max(6, Math.min(20, state.zoom + e.deltaY * .014)) }
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('lostpointercapture', up); el.addEventListener('wheel', wheel, { passive: false })
    return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('lostpointercapture', up); el.removeEventListener('wheel', wheel) }
  }, [gl])
  useEffect(() => {
    const interval = window.setInterval(() => {
      const position = worldFrame.local?.position
      if (!position) return
      const store = usePlaygroundStore.getState()
      const peers = [...worldFrame.remotes.values()]
      const nearby = peers.filter(person => distance(position, person.position) <= MAX_PROXIMITY_RADIUS).length
      const table = store.world.groups.find(group => distance(position, slots[group.slot]) < 5)
      const peer = peers.find(person => distance(position, person.position) < 3)
      const prompt = distance(position, gameDoor) < 3 ? 'Enter Game Zone' : table ? table.members.some(member => member.id === id) ? `Sit at ${table.name}` : `Request to join ${table.name}` : peer ? `Wave to ${peer.displayName.split(' ')[0]}` : ''
      if (nearby !== store.nearby || prompt !== store.prompt) usePlaygroundStore.setState({ nearby, prompt })
    }, 140)
    return () => window.clearInterval(interval)
  }, [id])
  useFrame(({ camera: view, clock }, delta) => {
    const local = worldFrame.local, state = camera.current
    if (!local) return
    const dt = Math.min(delta, .05), t = clock.elapsedTime, p = local.position
    const store = usePlaygroundStore.getState(), groups = store.world.groups
    const x = controls.x + Number(controls.keys.has('d') || controls.keys.has('arrowright')) - Number(controls.keys.has('a') || controls.keys.has('arrowleft'))
    const z = controls.z + Number(controls.keys.has('s') || controls.keys.has('arrowdown')) - Number(controls.keys.has('w') || controls.keys.has('arrowup'))
    const magnitude = Math.hypot(x, z), running = controls.run || controls.keys.has('shift')
    if (local.seatedGroupId) { state.ySpeed = 0; local.animState = 'sit' }
    else {
      if (!controls.blocked && !controls.chatFocus && magnitude > .1) {
        const dx = (x * Math.cos(state.angle) + z * Math.sin(state.angle)) / Math.max(1, magnitude), dz = (z * Math.cos(state.angle) - x * Math.sin(state.angle)) / Math.max(1, magnitude)
        const speed = (running ? 6.7 : 4.1) * dt
        if (clearAt(p[0] + dx * speed, p[2], groups)) p[0] += dx * speed
        if (clearAt(p[0], p[2] + dz * speed, groups)) p[2] += dz * speed
        local.rotationY = Math.atan2(dx, dz); local.animState = running ? 'run' : 'walk'
      } else if (local.animState !== 'wave') local.animState = 'idle'
      if (controls.jump && !controls.blocked && !controls.chatFocus && p[1] <= .01) state.ySpeed = 6.2
      controls.jump = false
      if (p[1] > 0 || state.ySpeed > 0) { p[1] = Math.max(0, p[1] + state.ySpeed * dt); state.ySpeed -= 17.5 * dt; if (p[1] > 0) local.animState = 'jump' }
    }
    const horizontal = Math.cos(state.pitch) * state.zoom
    const bob = !calm && !controls.blocked && !controls.chatFocus && magnitude > .1 ? Math.sin(t * (running ? 13 : 8)) * (running ? .09 : .055) : 0
    const elevation = surfaceHeight(p[0], p[2])
    state.dest.set(p[0] + Math.sin(state.angle) * horizontal, 1.45 + elevation + p[1] * (calm ? .18 : .72) + Math.sin(state.pitch) * state.zoom + bob, p[2] + Math.cos(state.angle) * horizontal)
    state.aim.lerp(state.aimTarget.set(p[0] - Math.sin(state.angle) * 3.45, 3.4 + elevation + p[1] * (calm ? .12 : .4), p[2] - Math.cos(state.angle) * 3.45), 1 - Math.exp(-9 * dt))
    if (!state.initialized) {
      view.position.copy(state.dest)
      state.aim.copy(state.aimTarget)
      state.initialized = true
    }
    if ('isPerspectiveCamera' in view) {
      const fov = Math.max(55, MathUtils.radToDeg(2 * Math.atan(.87 / view.aspect)))
      if (view.fov !== fov) { view.fov = fov; view.updateProjectionMatrix() }
    }
    view.position.lerp(state.dest, 1 - Math.exp(-7 * dt)); view.lookAt(state.aim); view.updateMatrixWorld()
    if (ring.current) { ring.current.position.set(p[0], .093, p[2]); ring.current.visible = controls.chatFocus }
    if (t - state.lastSend >= 1 / 14) { state.lastSend = t - (t - state.lastSend) % (1 / 14); worldFrame.send?.(local) }
  })
  return <mesh ref={ring} rotation-x={-Math.PI / 2} visible={false}><ringGeometry args={[7.93, 8, 64]} /><meshBasicMaterial color="#b2f5d5" transparent opacity={.64} depthWrite={false} /></mesh>
}

function Crowd({ calm, seasonal }: { calm: boolean; seasonal: boolean }) {
  const bots = useRef<import('@/lib/playground/types').Player[]>([])
  if (!bots.current.length) {
    bots.current = Array.from({ length: 20 }, (_, i) => ({
      userId: 'preview-' + i, displayName: 'Guest·' + (i+1), level: i + 1,
      gender: (['male','female','neutral'] as const)[i%3], petType: null, petNickname: null,
      position: [0,0,0], rotationY: i, animState: 'walk', seatedGroupId: null, updatedAt: 0
    }))
  }
  useFrame(({ clock }) => {
    bots.current.forEach((bot, i) => {
      const angle = clock.elapsedTime * (calm ? .065 : .22) + i
      const x = (i%5-2)*3.3 + Math.sin(angle)*.85
      const z = 9.7 + Math.floor(i/5)*3.45 + Math.cos(angle)*.85
      if (clearAt(x, z, [])) { bot.position[0] = x; bot.position[2] = z }
      bot.rotationY = angle + Math.PI/2
    })
  })
  return bots.current.map(bot => <StudentAvatar key={bot.userId} profile={bot} preview={bot} calm={calm} seasonal={seasonal} />)
}

function Contents({ profile, calm, seasonal, lighting, crowd }: { lighting: LightingMode; crowd: boolean; profile: Profile; calm: boolean; seasonal: boolean }) {
  const players = usePlaygroundStore(s => s.world.players), groups = usePlaygroundStore(s => s.world.groups)
  return <>
    <Drive id={profile.userId} calm={calm} /><Campus calm={calm} lighting={lighting} />
    {process.env.NODE_ENV === 'development' && crowd && <Crowd calm={calm} seasonal={seasonal} />}
    {groups.map(group => <GroupTable key={group.id} group={group} />)}
    <StudentAvatar profile={profile} local calm={calm} seasonal={seasonal} />
    {players.filter(player => player.userId !== profile.userId).map(player => <StudentAvatar key={player.userId} profile={player} calm={calm} seasonal={seasonal} />)}
  </>
}

export default function PlaygroundScene({ profile, fallback, lighting, crowd }: { lighting: LightingMode; crowd: boolean; profile: Profile; fallback: ReactNode }) {
  const calm = useCampusMotion(profile.userId)
  return <Canvas fallback={fallback} shadows="soft" dpr={[1, 2]} camera={{ position: [0, 7, 23], fov: 55, near: .1, far: 280 }} gl={{ antialias: true, toneMapping: ACESFilmicToneMapping, toneMappingExposure: 1.06, powerPreference: 'high-performance' }} aria-label="Interactive campus courtyard"><Contents lighting={lighting} crowd={crowd} profile={profile} calm={calm} seasonal={isNewYearSeason(new Date())} /></Canvas>
}
