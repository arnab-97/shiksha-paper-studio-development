'use client'

import { useEffect, useMemo } from 'react'
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three'
import { campusPaths, plazaRadius } from '@/lib/playground/collision'
import { Block } from './PetCompanion'

function texture(size: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  if (ctx) paint(ctx)
  const map = new CanvasTexture(canvas)
  map.wrapS = map.wrapT = RepeatWrapping
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 8
  return map
}

function seeded(seed: number) {
  return () => { seed = (Math.imul(1664525, seed) + 1013904223) >>> 0; return seed / 4294967296 }
}

export function CampusGround() {
  const maps = useMemo(() => {
    const stone = texture(512, ctx => {
      const next = seeded(29), colors = ['#b7a88b', '#c6b898', '#b9b298', '#d1bda1', '#b3a58f']
      ctx.fillStyle = '#928772'; ctx.fillRect(0, 0, 512, 512)
      for (let row = 0; row < 8; row++) {
        for (let col = 0; col < 4; col++) {
          const x = col * 128 + (row % 2 ? -64 : 0), y = row * 64
          const color = colors[Math.floor(next() * colors.length)]
          for (const offset of [0, 512]) {
            if (x >= 0 && offset) continue
            ctx.beginPath(); ctx.roundRect(x + offset + 2, y + 2, 124, 60, 6)
            ctx.fillStyle = color; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#dfcfad'; ctx.stroke()
            const noise = seeded(row * 41 + col + 487)
            for (let fleck = 0; fleck < 34; fleck++) {
              ctx.fillStyle = fleck % 2 ? '#5b4f3b1f' : '#fff0cf30'
              ctx.fillRect(x + offset + 7 + noise() * 112, y + 7 + noise() * 49, 1 + noise() * 4, 1 + noise() * 2)
            }
          }
        }
      }
    })
    const lawn = texture(256, ctx => {
      const next = seeded(57)
      ctx.fillStyle = '#729b55'; ctx.fillRect(0, 0, 256, 256)
      ctx.fillStyle = '#81a661'; ctx.fillRect(0, 0, 128, 256)
      for (let i = 0; i < 5100; i++) {
        ctx.fillStyle = ['#456a432b', '#b1bf7135', '#d0d68b4c'][i % 3]
        ctx.fillRect(next() * 256, next() * 256, 1 + next() * 2, 2 + next() * 3)
      }
    })
    lawn.repeat.set(16, 16)
    stone.repeat.set(plazaRadius * 2 / 4.6, plazaRadius * 2 / 4.6)
    const paths = campusPaths.map(({ width, length }) => { const map = stone.clone(); map.repeat.set(width / 4.6, length / 4.6); return map })
    return { stone, lawn, paths }
  }, [])
  useEffect(() => () => { maps.stone.dispose(); maps.lawn.dispose(); maps.paths.forEach(map => map.dispose()) }, [maps])
  return <>
    <mesh rotation-x={-Math.PI / 2} receiveShadow><planeGeometry args={[114, 114]} /><meshStandardMaterial map={maps.lawn} roughness={1} /></mesh>
    {campusPaths.map(({ x, z, width, length }, i) => <group key={i} position={[x, 0, z]}>
      <mesh position-y={.026} rotation-x={-Math.PI / 2} receiveShadow><planeGeometry args={[width, length]} /><meshStandardMaterial map={maps.paths[i]} roughness={.94} /></mesh>
      {[-1, 1].map(side => length > width
        ? <Block key={side} position={[side * width / 2, .032, 0]} size={[.15, .10, length]} color="#aaa389" shadow />
        : <Block key={side} position={[0, .032, side * length / 2]} size={[width, .10, .15]} color="#aaa389" shadow />)}
    </group>)}
    <mesh rotation-x={-Math.PI / 2} position-y={.048} receiveShadow><circleGeometry args={[plazaRadius, 64]} /><meshStandardMaterial map={maps.stone} roughness={.93} /></mesh>
    <mesh rotation-x={Math.PI / 2} position-y={.047}><torusGeometry args={[plazaRadius - .055, .067, 5, 64]} /><meshStandardMaterial color="#afaa8e" /></mesh>
  </>
}
