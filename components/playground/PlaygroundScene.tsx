'use client'

import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Component, useEffect, useRef, type ReactNode } from 'react'
import { PCFShadowMap, Vector3 } from 'three'
import { AdaptiveDpr } from '@react-three/drei'
import { clearAt, gameDoor, slots } from '@/lib/playground/collision'
import { controls, usePlaygroundStore, worldFrame } from '@/lib/playground/store'
import { distance, MAX_PROXIMITY_RADIUS, type Profile } from '@/lib/playground/types'
import { Campus } from './Campus'
import { GroupTable } from './GroupTable'
import { StudentAvatar } from './StudentAvatar'

export class SceneBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

function Drive({ id }: { id: string }) {
  const gl = useThree(s => s.gl)
  const ring = useRef<import('three').Mesh>(null)
  const camera = useRef({ angle: 0, pitch: .56, zoom: 11.2, ySpeed: 0, lastSend: 0, lastSense: 0, aim: new Vector3(0, 1.25, 12.82), aimTarget: new Vector3(), dest: new Vector3(), drag: false })
  useEffect(() => {
    const el = gl.domElement, state = camera.current
    const down = (e: PointerEvent) => { if (e.button !== 0) return; state.drag = true; el.setPointerCapture(e.pointerId) }
    const move = (e: PointerEvent) => { if (state.drag) { state.angle -= e.movementX * .006; state.pitch = Math.max(.24, Math.min(1.18, state.pitch + e.movementY * .005)) } }
    const up = () => { state.drag = false }
    const wheel = (e: WheelEvent) => { e.preventDefault(); state.zoom = Math.max(6, Math.min(20, state.zoom + e.deltaY * .014)) }
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('lostpointercapture', up); el.addEventListener('wheel', wheel, { passive: false })
    return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('lostpointercapture', up); el.removeEventListener('wheel', wheel) }
  }, [gl])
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
    state.dest.set(p[0] + Math.sin(state.angle) * horizontal, 1.45 + p[1] + Math.sin(state.pitch) * state.zoom, p[2] + Math.cos(state.angle) * horizontal)
    state.aim.lerp(state.aimTarget.set(p[0], 1.25 + p[1] * .4, p[2] - 1.18), 1 - Math.exp(-9 * dt))
    view.position.lerp(state.dest, 1 - Math.exp(-7 * dt)); view.lookAt(state.aim)
    if (ring.current) { ring.current.position.set(p[0], .093, p[2]); ring.current.visible = controls.chatFocus }
    if (t - state.lastSend >= .1) { state.lastSend = t; worldFrame.send?.(local) }
    if (t - state.lastSense >= .14) {
      state.lastSense = t
      const peers = [...worldFrame.remotes.values()].filter(person => person.userId !== id)
      const nearby = peers.filter(person => distance(p, person.position) <= MAX_PROXIMITY_RADIUS).length
      const table = groups.find(group => distance(p, slots[group.slot]) < 5)
      const friend = peers.find(person => distance(p, person.position) < 3)
      const prompt = distance(p, gameDoor) < 3 ? 'Enter Game Zone' : table ? table.members.some(member => member.id === id) ? `Sit at ${table.name}` : `Request to join ${table.name}` : friend ? `Wave to ${friend.displayName.split(' ')[0]}` : ''
      if (nearby !== store.nearby || prompt !== store.prompt) usePlaygroundStore.setState({ nearby, prompt })
    }
  })
  return <mesh ref={ring} rotation-x={-Math.PI / 2} visible={false}><ringGeometry args={[7.93, 8, 64]} /><meshBasicMaterial color="#b2f5d5" transparent opacity={.64} depthWrite={false} /></mesh>
}

function Contents({ profile }: { profile: Profile }) {
  const players = usePlaygroundStore(s => s.world.players), groups = usePlaygroundStore(s => s.world.groups)
  return <>
    <color attach="background" args={['#ecc6a6']} /><fog attach="fog" args={['#ecc6a6', 29, 79]} />
    <hemisphereLight color="#fff0d0" groundColor="#53766f" intensity={2.25} />
    <directionalLight position={[-12, 19, 9]} intensity={2.65} color="#ffe6b7" castShadow shadow-mapSize={[1024, 1024]} shadow-camera-left={-24} shadow-camera-right={24} shadow-camera-top={24} shadow-camera-bottom={-24} shadow-normalBias={.045} />
    <Drive id={profile.userId} /><Campus />
    {groups.map(group => <GroupTable key={group.id} group={group} />)}
    <StudentAvatar profile={profile} local />
    {players.filter(player => player.userId !== profile.userId).map(player => <StudentAvatar key={player.userId} profile={player} />)}
  </>
}

export default function PlaygroundScene({ profile, fallback }: { profile: Profile; fallback: ReactNode }) {
  return <Canvas fallback={fallback} shadows={{ type: PCFShadowMap }} dpr={[1, 1.4]} camera={{ position: [0, 8, 23], fov: 52, near: .1, far: 110 }} gl={{ antialias: true, powerPreference: 'high-performance' }} aria-label="Interactive campus courtyard"><AdaptiveDpr /><Contents profile={profile} /></Canvas>
}
