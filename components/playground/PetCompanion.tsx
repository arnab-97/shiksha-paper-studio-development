'use client'
import {pose} from '@/lib/playground/motion'
import {radial} from './campusMaterials'

import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { BoxGeometry, Group, MathUtils, MeshStandardMaterial, SphereGeometry, Vector3 } from 'three'
import { buddies, type BuddyId } from '@/app/student/pip-buddies'
import { surfaceHeight } from '@/lib/playground/collision'
import { worldFrame } from '@/lib/playground/store'
import type { Point } from '@/lib/playground/types'
import { SceneLabel } from './SceneLabel'

const sphere = new SphereGeometry(.5, 12, 8)
const box = new BoxGeometry(1, 1, 1)
const palette = new Map<string, MeshStandardMaterial>()
function material(color: string) {
  let surface = palette.get(color)
  if (!surface) { surface = new MeshStandardMaterial({ color, roughness: .85 }); palette.set(color, surface) }
  return surface
}

export function Orb({ position = [0, 0, 0], scale, color, shadow = false }: { position?: Point; scale: Point; color: string; shadow?: boolean }) {
  return <mesh frustumCulled={false} position={position} scale={scale} geometry={sphere} material={material(color)} castShadow={shadow} dispose={null} />
}
export function Block({ position, size, color, shadow = false }: { position: Point; size: Point; color: string; shadow?: boolean }) {
  return <mesh frustumCulled={false} position={position} scale={size} geometry={box} material={material(color)} castShadow={shadow} receiveShadow={shadow} dispose={null} />
}

const locomotion = { fox: 'ground', owl: 'fly', rabbit: 'ground', otter: 'ground', puppy: 'ground' } as const
const petShadow=radial(false)
const ink = '#352939'
const sides = [-1, 1] as const

export function PetCompanion({ pet, nickname, id, local, calm, seasonal }: { pet: BuddyId; nickname: string; id: string; local: boolean; calm: boolean; seasonal: boolean }) {
  const model = useRef<Group>(null), body = useRef<Group>(null), head = useRef<Group>(null), tail = useRef<Group>(null)
  const wings = useRef<(Group | null)[]>([]), ears = useRef<(Group | null)[]>([]), feet = useRef<(Group | null)[]>([])
  const target = useRef(new Vector3()), phase = useRef(0), motion = useRef(0)
  const fly = locomotion[pet] === 'fly', rabbit = pet === 'rabbit', puppy = pet === 'puppy', fox = pet === 'fox', otter = pet === 'otter'
  const { coat, soft, accent } = buddies[pet]
  useFrame(({ clock }, delta) => {
    const remote=worldFrame.remotes.get(id)
    const player = local ? worldFrame.local : remote&&pose(remote)
    const root = model.current, rig = body.current
    if (!root || !rig || !player) return
    const dt = Math.min(delta, .05), t = clock.elapsedTime, yaw = player.rotationY
    const run = player.animState === 'run', seated = player.animState === 'sit'
    const moving = run || player.animState === 'walk' || player.animState === 'jump'
    const smooth = 1 - Math.exp(-9 * dt), ease = calm ? .44 : 1
    motion.current = MathUtils.lerp(motion.current, Number(moving), smooth)
    const amount = motion.current, rest = 1 - amount
    phase.current += dt * (run ? 18 : 11)
    const stride = phase.current, hop = (rabbit ? Math.max(0, Math.sin(stride)) : Math.abs(Math.sin(stride))) * amount
    const circle = t * (calm ? .26 : .48) + yaw
    const orbit = fly ? rest * (seated?.21:calm ? .5 : 1.35) : 0
    const side = MathUtils.lerp(seated ? (fly?1.04:.82) : 1.57, fly ? 1.38 : 1.13, amount)
    const back = MathUtils.lerp(seated ? (fly?.54:player.seatedGroupId?1.08:-1.14) : .17, fly ? .88 : 1.45, amount)
    const height = surfaceHeight(player.position[0], player.position[2]) + .064 + (fly ? 1.82 + player.position[1] + Math.sin(t * (calm ? 1.3 : 2.8)) * .14 * ease : hop * (rabbit ? .31 : otter ? .13 : run ? .14 : .075) * (calm ? .72 : 1))
    target.current.set(player.position[0] + Math.cos(yaw) * side - Math.sin(yaw) * back + Math.cos(circle) * orbit, height, player.position[2] - Math.sin(yaw) * side - Math.cos(yaw) * back + Math.sin(circle) * orbit)
    if (root.position.y < -5 || root.position.distanceToSquared(target.current) > 64) root.position.copy(target.current)
    else root.position.lerp(target.current, smooth)
    if(player.zone==='game_zone'){root.position.x=MathUtils.clamp(root.position.x,-17.4,17.4);root.position.z=MathUtils.clamp(root.position.z,-13.4,13.4)}
    if (!fly) root.position.y = height
    if(shadow.current)shadow.current.position.y=surfaceHeight(root.position.x,root.position.z)+.079-height
    const facing = fly && !moving ? -circle : yaw
    const turn = Math.atan2(Math.sin(facing - root.rotation.y), Math.cos(facing - root.rotation.y))
    root.rotation.y += turn * smooth
    root.rotation.z = fly ? MathUtils.clamp(-turn * .34, -.27, .27) * ease : 0
    const sitting = (fox || puppy || rabbit) ? rest : 0
    rig.rotation.x = MathUtils.lerp(rig.rotation.x, (otter ? -.3 : -.15) * rest, smooth)
    rig.position.y = sitting * -.035
    rig.scale.set(1 + (rabbit ? (amount - hop) * .09 : 0), 1 + (rabbit ? hop * .22 - (amount - hop) * .15 : 0), 1)
    if (head.current) head.current.rotation.y = !fly ? Math.sin(t * (otter ? 1.65 : 1.2)) * rest * (otter ? .52 : .2) * ease : 0
    if (tail.current) tail.current.rotation.y = Math.sin(t * (moving ? 12 : 4)) * (puppy ? .78 : otter ? .51 : .43) * ease
    for (let i = 0; i < 2; i++) {
      const wing = wings.current[i], ear = ears.current[i]
      if (wing) wing.rotation.z = sides[i] * (.14 + Math.sin(t * (calm ? 6 : moving ? 12 : 8)) * .67 * ease)
      if (ear) ear.rotation.z = sides[i] * ((puppy ? -.24 : .12) + rest * Math.pow(Math.max(0, Math.sin(t * 2.6 + i)), 12) * .27 * ease)
    }
    feet.current.forEach((foot, i) => {
      if (foot) foot.rotation.x = Math.sin(stride + (rabbit ? (i % 2) * Math.PI : (i % 3 ? Math.PI : 0))) * .69 * amount + (i % 2 === 0 ? -.66 * sitting : 0)
    })
  },-1)
  const shadow=useRef<import('three').Mesh>(null)
  const top = Math.max(fly?.7:rabbit?1.02:fox?.88:.78,seasonal?1:0)
  return <group frustumCulled={false} ref={model} position={[0, -10, 0]}>
    {!fly&&<mesh ref={shadow} frustumCulled={false} rotation-x={-Math.PI/2}><planeGeometry args={[1.1,1.6]}/><meshBasicMaterial transparent opacity={.89} map={petShadow} depthWrite={false}/></mesh>}
    <group frustumCulled={false} scale={1.25}><group frustumCulled={false} ref={body}>
      {fly ? <>
        <Orb position={[0, .23, 0]} scale={[.48, .56, .42]} color={coat} />
        <Orb position={[0, .22, .14]} scale={[.35, .39, .19]} color={soft} />
        <Orb position={[0, .49, .065]} scale={[.54, .40, .41]} color={coat} />
        {sides.map((side, i) => <group frustumCulled={false} key={side}>
          <group frustumCulled={false} position={[side * .123, .49, .23]}><Orb scale={[.23, .21, .10]} color={soft} /><Orb position={[0, 0, .047]} scale={[.145, .15, .067]} color="#e9af4e" /><Orb position={[0, 0, .082]} scale={[.079, .091, .036]} color={ink} /><Orb position={[-.017, .025, .098]} scale={[.03, .03, .019]} color="#fff3d8" /></group>
          <Orb position={[side * .105, .008, .09]} scale={[.13, .095, .18]} color={accent} />
          <group frustumCulled={false} ref={node => { wings.current[i] = node }} position={[side * .19, .29, 0]}>
            <Orb position={[side * .22, 0, -.025]} scale={[.56, .15, .33]} color={coat} />
            {[0, 1, 2, 3].map(j => <group frustumCulled={false} key={j} position={[side * (.2 + j * .093), 0, -.115 + j * .015]} rotation-y={side * (.39 - j * .12)}><Orb scale={[.135, .09, .31 - j * .017]} color={j % 2 ? '#735f9b' : '#9a87c8'} /></group>)}
          </group>
        </group>)}
        <mesh frustumCulled={false} position={[0, .414, .312]} rotation-z={Math.PI}><coneGeometry args={[.066, .112, 4]} /><meshStandardMaterial color={accent} /></mesh>
        <Orb position={[0, .11, -.22]} scale={[.235, .105, .35]} color="#735f9b" />
      </> : <>
        <Orb position={[0, .32, -.06]} scale={[.48, .43, otter ? .74 : .65]} color={coat} shadow={local} />
        <Orb position={[0, .30, .155]} scale={[.37, .33, .30]} color={soft} />
        <group frustumCulled={false} ref={head} position={[0, .51, .23]}>
          <Orb scale={[.46, .43, .42]} color={coat} />
          <Orb position={[0, -.087, .16]} scale={[.32, .19, .23]} color={puppy ? accent : soft} />
          <Orb position={[0, -.045, .268]} scale={[.091, .061, .062]} color={rabbit ? accent : ink} />
          {sides.map((side, i) => <group frustumCulled={false} key={side}>
            <Orb position={[side * .122, .027, .173]} scale={[.058, .075, .041]} color={ink} />
            <Orb position={[side * .122 - .009, .041, .194]} scale={[.021, .025, .014]} color="#fff3d8" />
            <group frustumCulled={false} ref={node => { ears.current[i] = node }} position={[side * (puppy ? .194 : .148), .133, -.047]}>
              {fox ? <><mesh frustumCulled={false} position-y={.102}><coneGeometry args={[.102, .26, 5]} /><meshStandardMaterial color={coat} /></mesh><mesh frustumCulled={false} position={[0, .194, 0]}><coneGeometry args={[.037, .085, 5]} /><meshStandardMaterial color={ink} /></mesh></> : <>
                <Orb position={[side * (puppy ? .045 : 0), puppy ? -.07 : rabbit ? .16 : .015, 0]} scale={puppy ? [.14, .31, .17] : rabbit ? [.125, .39, .13] : [.16, .16, .13]} color={puppy ? accent : coat} />
                {!puppy && <Orb position={[0, rabbit ? .174 : .02, .058]} scale={rabbit ? [.067, .28, .034] : [.086, .078, .032]} color={rabbit ? '#e3a4b2' : soft} />}
              </>}
            </group>
          </group>)}
        </group>
        {sides.flatMap((x, i) => sides.map((z, j) => <group frustumCulled={false} key={`${x}:${z}`} ref={node => { feet.current[i * 2 + j] = node }} position={[x * .146, .23, z * .19 - .035]}><Orb position={[0, -.10, .023]} scale={[.135, .23, .18]} color={coat} /><Orb position={[0, -.173, .056]} scale={[.136, .1, .17]} color={fox ? ink : soft} /></group>))}
        <group frustumCulled={false} ref={tail} position={[0, .35, -.33]} rotation-x={puppy ? .75 : fox ? .49 : .03}>
          {rabbit ? <Orb position={[0, 0, -.053]} scale={[.225, .22, .22]} color={soft} /> : <>
            <Orb position={[0, 0, otter ? -.24 : -.2]} scale={fox ? [.31, .29, .57] : otter ? [.19, .14, .61] : [.13, .15, .40]} color={coat} />
            <Orb position={[0, .014, otter ? -.51 : fox ? -.413 : -.347]} scale={fox ? [.20, .20, .24] : [.085, .088, .21]} color={fox ? soft : coat} />
          </>}
        </group>
      </>}
      {seasonal && <group frustumCulled={false} position={[.045, fly ? .697 : .712, .055]} rotation-z={-.21}><mesh frustumCulled={false} position-y={.12}><coneGeometry args={[.11, .26, 12]} /><meshStandardMaterial color="#bc77ab" roughness={.82} /></mesh><Orb position={[0, .255, 0]} scale={[.074, .074, .074]} color="#ffd28c" /><Orb scale={[.235, .045, .235]} color="#ffd28c" /></group>}
    </group></group>
    <SceneLabel position={[0, 1.25*top+.22, 0]} text={nickname} kind="pet" localPet={local} />
  </group>
}
