'use client'

import { useFrame } from '@react-three/fiber'
import { SceneLabel } from './SceneLabel'
import { useRef } from 'react'
import { Group, MathUtils, Vector3 } from 'three'
import type { Profile } from '@/lib/playground/types'
import { usePlaygroundStore, worldFrame } from '@/lib/playground/store'
import { PetCompanion, Orb, Block } from './PetCompanion'

export function StudentAvatar({ profile, local = false }: { profile: Profile; local?: boolean }) {
  const model = useRef<Group>(null)
  const arms = useRef<(Group | null)[]>([])
  const legs = useRef<(Group | null)[]>([])
  const target = useRef(new Vector3())
  const initialized = useRef(false)
  const bubble = usePlaygroundStore(s => s.world.messages.find(m => m.senderId === profile.userId && !m.groupId))
  const friend = usePlaygroundStore(s => s.world.contacts.some(c => c.id === profile.userId && c.relationship === 'friend'))
  const marked = usePlaygroundStore(s => s.marker === profile.userId)
  const outfit = profile.gender === 'female' ? '#ed9a7e' : profile.gender === 'male' ? '#919cf1' : '#6dcbbc'
  const skin = profile.gender === 'neutral' ? '#b87954' : '#dc9b73'
  const hair = profile.gender === 'female' ? '#502f29' : '#343047'
  useFrame(({ clock }, dt) => {
    const actor = local ? worldFrame.local : worldFrame.remotes.get(profile.userId)
    if (!model.current || !actor) return
    const smoothing = 1 - Math.exp(-12 * dt)
    target.current.set(...actor.position)
    if (!initialized.current || local) model.current.position.copy(target.current)
    else model.current.position.lerp(target.current, smoothing)
    initialized.current = true
    const yaw = model.current.rotation.y
    model.current.rotation.y += Math.atan2(Math.sin(actor.rotationY - yaw), Math.cos(actor.rotationY - yaw)) * smoothing
    const mode = actor.animState
    const stride = mode === 'walk' ? 0.58 : mode === 'run' ? 1.0 : 0
    const phase = clock.elapsedTime * (mode === 'run' ? 12 : 8)
    for (let i = 0; i < 2; i++) {
      const arm = arms.current[i], leg = legs.current[i]
      const swing = Math.sin(phase) * stride * (i ? -1 : 1)
      if (leg) leg.rotation.x = MathUtils.lerp(leg.rotation.x, mode === 'sit' ? -1.22 : mode === 'jump' ? -0.28 : swing, smoothing)
      if (arm) {
        arm.rotation.x = MathUtils.lerp(arm.rotation.x, mode === 'sit' ? -0.48 : mode === 'jump' ? -0.72 : -swing, smoothing)
        arm.rotation.z = MathUtils.lerp(arm.rotation.z, mode === 'wave' && i === 1 ? 2.5 + Math.sin(phase) * 0.25 : (i ? 0.13 : -0.13), smoothing)
      }
    }
  })
  return <>
    <group ref={model} position={local ? [0, 0, 14] : [0, -10, 0]}>
      <Orb position={[0, 1.59, 0]} scale={[.66, .65, .59]} color={skin} />
      <Orb position={[0, 1.77, -.055]} scale={[.72, .44, .63]} color={hair} />
      {profile.gender === 'female' ? <><Orb position={[0, 1.34, -.26]} scale={[.66, .86, .33]} color={hair} /><Orb position={[.29, 1.75, -.08]} scale={[.22, .52, .54]} color={hair} /></> : <Orb position={[-.17, 1.82, .12]} scale={[.46, .27, .52]} color={hair} />}
      {[-1, 1].map(side => <group key={side} position={[side * .132, 1.60, .273]}><Orb scale={[.065, .087, .035]} color="#292941" /><Orb position={[.013, .015, .014]} scale={[.025, .025, .02]} color="#faf4e6" /></group>)}
      <Block position={[0, 1.02, 0]} size={[.55, .58, .39]} color={outfit} />
      <Orb position={[0, 1.23, -.17]} scale={[.56, .27, .29]} color={outfit} />
      <Block position={[0, 1.01, -.25]} size={[.40, .43, .20]} color="#e4b768" />
      <Block position={[0, .95, -.365]} size={[.29, .17, .055]} color="#f0ca84" />
      {[-1, 1].map((side, i) => <group key={side}>
        <group ref={node => { arms.current[i] = node }} position={[side * .33, 1.22, 0]}>
          <Block position={[0, -.18, 0]} size={[.18, .40, .20]} color={outfit} /><Orb position={[0, -.42, 0]} scale={[.17, .17, .17]} color={skin} />
        </group>
        <group ref={node => { legs.current[i] = node }} position={[side * .15, .77, 0]}>
          <Block position={[0, -.27, 0]} size={[.23, .58, .24]} color="#36445a" /><Block position={[0, -.62, .055]} size={[.26, .19, .34]} color="#f2e6ce" />
        </group>
      </group>)}
      <SceneLabel key={bubble?.id ?? 'label'} position={[0, 2.25, 0]} text={local ? `${profile.displayName.split(' ')[0]} (You)` : profile.displayName} detail={String(profile.level)} kind={local ? 'local' : friend ? 'friend' : 'player'} marked={marked} bubble={bubble && Date.now() - bubble.sentAt < 5000 ? bubble.body : undefined} />
    </group>
    {profile.petId && <PetCompanion pet={profile.petId} id={profile.userId} local={local} />}
  </>
}
