'use client'

import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Component, useEffect, useRef, type ReactNode } from 'react'
import { PCFShadowMap, Vector3 } from 'three'
import { isNewYearSeason } from '@/app/student/new-year-season'
import { useCampusMotion } from './useCampusMotion'
import { clearAt, gameDoor, slots } from '@/lib/playground/collision'
import { controls, sampleRemoteMotion, usePlaygroundStore, worldFrame } from '@/lib/playground/store'
import { distance, MAX_PROXIMITY_RADIUS, type Profile } from '@/lib/playground/types'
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
  const camera = useRef({ angle: 0, pitch: .40, zoom: 10.9, ySpeed: 0, aim: new Vector3(0, 2.16, 10.8), aimTarget: new Vector3(), dest: new Vector3(), drag: false })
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
    sampleRemoteMotion(performance.now(), delta)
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
    state.dest.set(p[0] + Math.sin(state.angle) * horizontal, 1.45 + p[1] * (calm ? .18 : .72) + Math.sin(state.pitch) * state.zoom + bob, p[2] + Math.cos(state.angle) * horizontal)
    state.aim.lerp(state.aimTarget.set(p[0] - Math.sin(state.angle) * 3.45, 2.15 + p[1] * (calm ? .12 : .4), p[2] - Math.cos(state.angle) * 3.45), 1 - Math.exp(-9 * dt))
    view.position.lerp(state.dest, 1 - Math.exp(-7 * dt)); view.lookAt(state.aim); view.updateMatrixWorld()
    if (ring.current) { ring.current.position.set(p[0], .093, p[2]); ring.current.visible = controls.chatFocus }
    worldFrame.send?.(local)
  }, -1)
  return <mesh ref={ring} rotation-x={-Math.PI / 2} visible={false}><ringGeometry args={[7.93, 8, 64]} /><meshBasicMaterial color="#b2f5d5" transparent opacity={.64} depthWrite={false} /></mesh>
}

function Contents({ profile, calm, seasonal }: { profile: Profile; calm: boolean; seasonal: boolean }) {
  const players = usePlaygroundStore(s => s.world.players), groups = usePlaygroundStore(s => s.world.groups)
  return <>
    <fog attach="fog" args={['#deebda', 31, 81]} />
    <hemisphereLight color="#d3eaff" groundColor="#8f8256" intensity={1.75} />
    <directionalLight position={[-16, 26, 12]} intensity={2.15} color="#fff0d0" castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-31} shadow-camera-right={31} shadow-camera-top={30} shadow-camera-bottom={-30} shadow-camera-far={79} shadow-normalBias={.037} />
    <Drive id={profile.userId} calm={calm} /><Campus calm={calm} />
    {groups.map(group => <GroupTable key={group.id} group={group} />)}
    <StudentAvatar profile={profile} local calm={calm} seasonal={seasonal} />
    {players.filter(player => player.userId !== profile.userId).map(player => <StudentAvatar key={player.userId} profile={player} calm={calm} seasonal={seasonal} />)}
  </>
}

export default function PlaygroundScene({ profile, fallback }: { profile: Profile; fallback: ReactNode }) {
  const calm = useCampusMotion(profile.userId)
  return <Canvas fallback={fallback} shadows={{ type: PCFShadowMap }} dpr={[1, 2]} camera={{ position: [0, 7, 23], fov: 54, near: .1, far: 132 }} gl={{ antialias: true, powerPreference: 'high-performance' }} aria-label="Interactive campus courtyard"><Contents profile={profile} calm={calm} seasonal={isNewYearSeason(new Date())} /></Canvas>
}
