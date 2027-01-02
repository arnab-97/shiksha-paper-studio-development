'use client'

import { useFrame } from '@react-three/fiber'
import { SceneLabel } from './SceneLabel'
import { useLayoutEffect, useRef } from 'react'
import { Group, MathUtils, Vector3, type Mesh } from 'three'
import type { Profile } from '@/lib/playground/types'
import { usePlaygroundStore, worldFrame } from '@/lib/playground/store'
import { PetCompanion, Orb } from './PetCompanion'

export function StudentAvatar({ profile, local = false, calm, seasonal }: { profile: Profile; local?: boolean; calm: boolean; seasonal: boolean }) {
  const model = useRef<Group>(null), shadow = useRef<Mesh>(null)
  const arms = useRef<(Group | null)[]>([])
  const legs = useRef<(Group | null)[]>([])
  const target = useRef(new Vector3())
  const initialized = useRef(false)
  const animPhaseRef = useRef(0), strideRef = useRef(0)
  const bubble = usePlaygroundStore(s => s.world.messages.find(m => m.senderId === profile.userId && !m.groupId))
  const friend = usePlaygroundStore(s => s.world.contacts.some(c => c.id === profile.userId && c.relationship === 'friend'))
  const marked = usePlaygroundStore(s => s.marker === profile.userId)
  const outfit = profile.gender === 'female' ? '#ed9a7e' : profile.gender === 'male' ? '#919cf1' : '#6dcbbc'
  const skin = profile.gender === 'neutral' ? '#b87954' : '#dc9b73'
  const hair = profile.gender === 'female' ? '#502f29' : '#343047'
  useLayoutEffect(() => { if (!local) model.current?.traverse(node => { node.frustumCulled = false }) }, [local, profile.gender])
  useFrame(({ clock }, dt) => {
    const actor = local ? worldFrame.local : worldFrame.remotes.get(profile.userId)
    if (!model.current || !actor) return
    const smoothing = 1 - Math.exp(-12 * dt)
    const beforeX = model.current.position.x, beforeZ = model.current.position.z
    target.current.set(actor.position[0], actor.position[1] - (actor.animState === 'sit' ? .70 : 0), actor.position[2])
    const spawned = !initialized.current || Math.hypot(target.current.x - beforeX, target.current.z - beforeZ) > 8
    if (spawned) model.current.position.copy(target.current)
    else if (local) {
      model.current.position.x = target.current.x; model.current.position.z = target.current.z
      model.current.position.y = MathUtils.lerp(model.current.position.y, target.current.y, actor.animState === 'jump' ? 1 : smoothing)
    } else model.current.position.copy(target.current)
    initialized.current = true
    if (shadow.current) {
      shadow.current.position.set(model.current.position.x, .079, model.current.position.z)
      shadow.current.scale.setScalar(1 + actor.position[1] * .18)
    }
    const yaw = model.current.rotation.y
    if (!local) model.current.rotation.y = actor.rotationY
    else model.current.rotation.y += Math.atan2(Math.sin(actor.rotationY - yaw), Math.cos(actor.rotationY - yaw)) * smoothing
    const mode = actor.animState
    const speed = spawned ? 0 : Math.hypot(model.current.position.x - beforeX, model.current.position.z - beforeZ) / Math.max(dt, .001)
    animPhaseRef.current += Math.min(speed, 8) * 1.9 * dt
    const walkingStride = mode === 'walk' || mode === 'run' ? Math.min(1, speed / 6.7) : 0
    strideRef.current = MathUtils.lerp(strideRef.current, walkingStride, smoothing)
    const stride = strideRef.current
    const phase = animPhaseRef.current
    for (let i = 0; i < 2; i++) {
      const arm = arms.current[i], leg = legs.current[i]
      const swing = Math.sin(phase) * stride * (i ? -1 : 1)
      if (leg) leg.rotation.x = MathUtils.lerp(leg.rotation.x, mode === 'sit' ? -1.22 : mode === 'jump' ? -0.28 : swing, smoothing)
      if (arm) {
        arm.rotation.x = MathUtils.lerp(arm.rotation.x, mode === 'sit' ? -0.48 : mode === 'jump' ? -0.72 : -swing, smoothing)
        arm.rotation.z = MathUtils.lerp(arm.rotation.z, mode === 'wave' && i === 1 ? 2.5 + Math.sin(clock.elapsedTime * 8) * 0.25 : (i ? 0.13 : -0.13), smoothing)
      }
    }
  })
  return <>
    <group ref={model} position={local ? [0, 0, 14] : [0, -10, 0]}>
      <Orb position={[0, 1.59, 0]} scale={[.66, .65, .59]} color={skin} />
      <Orb position={[0, 1.77, -.055]} scale={[.72, .44, .63]} color={hair} />
      {profile.gender === 'female' ? <><Orb position={[0, 1.34, -.26]} scale={[.66, .86, .33]} color={hair} /><Orb position={[.29, 1.75, -.08]} scale={[.22, .52, .54]} color={hair} /></> : <Orb position={[-.17, 1.82, .12]} scale={[.46, .27, .52]} color={hair} />}
      {[-1, 1].map(side => <group key={side} position={[side * .132, 1.60, .273]}><Orb scale={[.065, .087, .035]} color="#292941" /><Orb position={[.013, .015, .014]} scale={[.025, .025, .02]} color="#faf4e6" /></group>)}
      <Orb position={[0, 1.05, 0]} scale={[.63, .66, .46]} color={outfit} shadow={local} />
      <Orb position={[0, 1.25, -.13]} scale={[.58, .28, .34]} color={outfit} />
      <Orb position={[0, 1.04, -.28]} scale={[.49, .57, .34]} color="#355d69" />
      <Orb position={[0, .95, -.412]} scale={[.37, .27, .13]} color="#56818a" />
      {[-.18, .18].map(x => <Orb key={x} position={[x, 1.09, .174]} scale={[.069, .41, .083]} color="#355d69" />)}
      <Orb position={[0, 1.501, .286]} scale={[.102, .03, .037]} color="#9e5651" />
      {[-1, 1].map((side, i) => <group key={side}>
        <group ref={node => { arms.current[i] = node }} position={[side * .33, 1.22, 0]}>
          <Orb position={[0, -.17, 0]} scale={[.22, .49, .22]} color={outfit} /><Orb position={[0, -.40, 0]} scale={[.173, .20, .174]} color={skin} />
        </group>
        <group ref={node => { legs.current[i] = node }} position={[side * .15, .77, 0]}>
          <Orb position={[0, -.25, 0]} scale={[.25, .68, .245]} color="#3e5574" />
          <Orb position={[0, -.59, .055]} scale={[.27, .22, .36]} color="#e6ded0" />
          <Orb position={[0, -.65, .069]} scale={[.278, .077, .388]} color="#fbf0d9" />
        </group>
      </group>)}
      <SceneLabel key={bubble?.id ?? 'label'} position={[0, 2.26, 0]} text={`${profile.displayName.trim().split(/\s+/)[0]}${local ? ' (You)' : ''}`} detail={`Lv.${profile.level}`} kind={local ? 'local' : friend ? 'friend' : 'player'} marked={marked} bubble={bubble?.body} bubbleUntil={bubble ? bubble.sentAt + 5000 : undefined} />
    </group>
    <mesh ref={shadow} frustumCulled={local} rotation-x={-Math.PI / 2}><circleGeometry args={[.46, 20]} /><meshBasicMaterial color="#314637" transparent opacity={.22} depthWrite={false} polygonOffset polygonOffsetFactor={-2} /></mesh>
    {profile.petType && profile.petNickname && <PetCompanion key={profile.petType} pet={profile.petType} nickname={profile.petNickname} id={profile.userId} local={local} calm={calm} seasonal={seasonal} />}
  </>
}
