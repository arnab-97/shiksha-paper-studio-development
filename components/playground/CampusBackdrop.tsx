'use client'

import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { BackSide, Color, type Group } from 'three'
import { Block, Orb } from './PetCompanion'

const skyVertex = `varying vec3 vPoint; void main() { vPoint = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const skyFragment = `uniform vec3 highColor; uniform vec3 lowColor; varying vec3 vPoint; void main() {
  float rise = smoothstep(-0.08, 0.56, normalize(vPoint).y);
  gl_FragColor = vec4(mix(lowColor, highColor, rise), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
const clouds = [[-41, 14, -32], [-23, 17, -44], [0, 14, -45], [25, 16, -49], [47, 15, -38]] as const

export function CampusBackdrop({ calm }: { calm: boolean }) {
  const bank = useRef<Group>(null)
  const uniforms = useMemo(() => ({ highColor: { value: new Color('#65aee3') }, lowColor: { value: new Color('#e6e6c3') } }), [])
  useFrame(({ clock }) => { if (bank.current) bank.current.position.x = Math.sin(clock.elapsedTime * (calm ? .018 : .044)) * (calm ? 1.6 : 4.3) })
  return <>
    <mesh><sphereGeometry args={[101, 32, 20]} /><shaderMaterial side={BackSide} depthWrite={false} vertexShader={skyVertex} fragmentShader={skyFragment} uniforms={uniforms} /></mesh>
    <group ref={bank}>{clouds.map(([x, y, z], i) => <group key={i} position={[x, y, z]} scale={1 + i % 3 * .25}>
      <Orb scale={[8, 2.2, 3.4]} color="#e4eef1" />
      <Orb position={[-1.45, .8, .12]} scale={[3.8, 3.05, 3.05]} color="#fff5df" />
      <Orb position={[1.1, 1.05, -.19]} scale={[3.55, 3.75, 3.23]} color="#fff9e6" />
      <Orb position={[2.78, .18, -.10]} scale={[3.25, 2.5, 3.1]} color="#edf3ef" />
    </group>)}</group>
    {[-32, -15, 2, 20, 38].map((x, i) => <group key={x} position={[x, 0, -34 - i % 2 * 3]}>
      <Block position={[0, 4.3, 0]} size={[15.5, 8.6 + (i % 2) * 1.5, 6]} color={i % 2 ? '#ae846d' : '#bf9275'} />
      <Block position={[0, 8.72 + (i % 2) * .75, 0]} size={[16, .48, 6.4]} color="#d7bd93" />
      {[2, 4.35, 6.65].map(y => <group key={y}>
        <Block position={[0, y - .83, 3.03]} size={[15.55, .13, .14]} color="#d6b69a" />
        {[-5.7, -2.85, 0, 2.85, 5.7].map(xx => <group key={xx}>
          <Block position={[xx, y, 3.05]} size={[1.64, 1.54, .15]} color="#dac9a6" />
          <Block position={[xx, y, 3.15]} size={[1.26, 1.19, .08]} color="#638691" />
        </group>)}
      </group>)}
    </group>)}
    {[-27.7, 27.7].map(side => <group key={side} position={[side, 0, 0]}>
      {[.48, 1.22].map(y => <Block key={y} position={[0, y, 0]} size={[.17, .125, 55.4]} color="#576c55" />)}
      {Array.from({ length: 15 }, (_, i) => <Block key={i} position={[0, .66, i * 3.94 - 27.55]} size={[.25, 1.4, .24]} color="#607258" />)}
    </group>)}
    {[.48, 1.22].map(y => <Block key={y} position={[0, y, -27.7]} size={[55.4, .125, .17]} color="#576c55" />)}
    {Array.from({ length: 15 }, (_, i) => <Block key={i} position={[i * 3.94 - 27.55, .66, -27.7]} size={[.25, 1.4, .24]} color="#607258" />)}
  </>
}
