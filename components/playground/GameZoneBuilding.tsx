'use client'

import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { CanvasTexture, SRGBColorSpace, type MeshStandardMaterial } from 'three'
import { Block } from './PetCompanion'

function arcadeSign() {
  const canvas = document.createElement('canvas'); canvas.width = 768; canvas.height = 240
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.fillStyle = '#263249'; ctx.fillRect(0, 0, 768, 240)
    for (const [offset, color] of [[9, '#e89e85'], [23, '#99dcca'], [37, '#a492cf']] as const) {
      ctx.beginPath(); ctx.roundRect(offset, offset, 768 - 2 * offset, 240 - 2 * offset, 54)
      ctx.lineWidth = 6; ctx.strokeStyle = color; ctx.stroke()
    }
    ctx.font = '900 104px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.fillStyle = '#ffdfa1'; ctx.fillText('GAME ZONE', 384, 124, 667)
    ctx.fillStyle = '#b4e6cb'; ctx.fillRect(228, 185, 312, 4)
  }
  const sign = new CanvasTexture(canvas); sign.colorSpace = SRGBColorSpace; sign.anisotropy = 8
  return sign
}

export function GameZoneBuilding({ calm }: { calm: boolean }) {
  const neon = useRef<MeshStandardMaterial>(null)
  const sign = useMemo(arcadeSign, [])
  useEffect(() => () => sign.dispose(), [sign])
  useFrame(({ clock }) => { if (neon.current) neon.current.emissiveIntensity = calm ? .65 : .7 + Math.sin(clock.elapsedTime * 2) * .17 })
  return <group position={[14, 0, -12.5]}>
    <Block position={[0, .17, 0]} size={[10.5, .34, 9.62]} color="#a19686" shadow />
    <Block position={[0, 2.06, -4.1]} size={[9.8, 3.78, 1.25]} color="#343b60" shadow />
    {[-1, 1].map(side => <group key={side} position={[side * 3.4, 0, -.13]}>
      <Block position={[0, 2.06, 0]} size={[3.05, 3.78, 8.60]} color={side < 0 ? '#4c597a' : '#414866'} shadow />
      <Block position={[0, 1.9, 4.34]} size={[1.98, 2.43, .20]} color="#dac29d" />
      <Block position={[0, 1.9, 4.46]} size={[1.71, 2.12, .066]} color={side < 0 ? '#644e79' : '#355e70'} />
      {[0, 1, 2].map(i => <group key={i} position={[(i - 1) * .42, 2.29 - i % 2 * .27, 4.52]} rotation-z={(i - 1) * .38}>
        <Block position={[0, 0, 0]} size={[.36, .14, .032]} color={i % 2 ? '#f4bb82' : '#a0d4be'} />
        <Block position={[0, 0, 0]} size={[.14, .36, .034]} color={i % 2 ? '#f4bb82' : '#a0d4be'} />
      </group>)}
      <Block position={[0, 1.23, 4.53]} size={[.99, .067, .028]} color="#e3a7ac" />
    </group>)}
    <Block position={[0, 4.04, -.10]} size={[10.55, .46, 9.56]} color="#426875" shadow />
    <Block position={[0, 4.37, -.08]} size={[8.8, .35, 8.01]} color="#506b7c" />
    <Block position={[0, 3.55, 4.40]} size={[10.06, .24, .25]} color="#dd9688" />
    <mesh position={[0, 3.78, 4.56]}><boxGeometry args={[10.1, .105, .13]} /><meshStandardMaterial ref={neon} color="#a1ecd5" emissive="#66c7a9" /></mesh>
    <Block position={[0, 4.18, 4.52]} size={[6.33, 2.02, .19]} color="#363659" />
    <mesh position={[0, 4.18, 4.63]}><planeGeometry args={[6.22, 1.94]} /><meshBasicMaterial map={sign} toneMapped={false} /></mesh>
    <mesh position={[0, 1.81, 4.21]}><ringGeometry args={[1.86, 2.0, 24, 1, 0, Math.PI]} /><meshStandardMaterial color="#eeb697" side={2} emissive="#cc7e70" emissiveIntensity={.28} /></mesh>
    {[-1.9, 1.9].map(x => <Block key={x} position={[x, 1.04, 4.20]} size={[.17, 1.63, .16]} color="#dfab91" />)}
    <Block position={[0, .10, 5.2]} size={[3.8, .20, 1.61]} color="#aaa199" />
    <Block position={[0, .177, 4.81]} size={[3.5, .23, 1.14]} color="#b7aa9e" />
    <mesh position={[0, .083, 6.41]} rotation-x={-Math.PI / 2}><ringGeometry args={[.76, .83, 32]} /><meshBasicMaterial color="#a7e7d0" transparent opacity={.89} depthWrite={false} /></mesh>
    <mesh position={[0, .086, 6.41]} rotation-x={-Math.PI / 2}><circleGeometry args={[.76, 32]} /><meshBasicMaterial color="#79c9bf" transparent opacity={.24} depthWrite={false} /></mesh>
    {[-1.06, 0, 1.06].map((x, i) => <group key={x} position={[x, 0, 1.48 - (i % 2) * .9]}>
      <Block position={[0, 1.25, 0]} size={[.73, 1.82, .54]} color={i % 2 ? '#664368' : '#315568'} />
      <Block position={[0, 1.53, .28]} size={[.62, .59, .087]} color="#262538" />
      <mesh position={[0, 1.53, .326]}><planeGeometry args={[.42, .38]} /><meshBasicMaterial color={i % 2 ? '#caa5e7' : '#6fdab4'} /></mesh>
      <Block position={[0, 1.15, .34]} size={[.72, .115, .36]} color="#8e779e" />
    </group>)}
    <pointLight position={[0, 2.25, 2.2]} color="#f1be90" intensity={18} decay={2} distance={7} />
  </group>
}
