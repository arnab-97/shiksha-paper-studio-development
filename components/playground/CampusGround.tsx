'use client'

import { useMemo } from 'react'
import * as T from 'three'
import { campusPaths, plazaRadius } from '@/lib/playground/collision'
import { finish } from './campusMaterials'
import { CampusKit, tau } from './campusKit'

function onPath(x: number, z: number) {
  return campusPaths.some((p) => Math.abs(x - p.x) < p.width / 2 && Math.abs(z - p.z) < p.length / 2)
}
export function curbs(k: CampusKit) {
  for (const p of campusPaths) {
    for (const side of [-1, 1])
      for (const alongZ of [true, false]) {
        const span = alongZ ? p.length : p.width,
          n = Math.ceil(span / 1.12)
        for (let i = 0; i < n; i++) {
          const along = span * ((i + 0.5) / n - 0.5)
          const x = p.x + (alongZ ? (side * p.width) / 2 : along),
            z = p.z + (alongZ ? along : (side * p.length) / 2)
          if (Math.hypot(x, z) < 12.1 || onPath(x + (alongZ ? 0.18 * side : 0), z + (alongZ ? 0 : 0.18 * side))) continue
          k.add(
            'bevel',
            [x, 0.08, z],
            alongZ ? [0.26, 0.18, span / n - 0.015] : [span / n - 0.015, 0.18, 0.26],
            i % 3 ? '#fff4de' : '#ddd4c6',
            'stone'
          )
          k.ao(x, z, alongZ ? 0.85 : 2, alongZ ? 2 : 0.85, 0.059)
        }
      }
  }
  for (let i = 0; i < 80; i++) {
    const a = (i * tau) / 80,
      x = Math.sin(a) * 12,
      z = Math.cos(a) * 12
    if (!onPath(x, z)) k.add('bevel', [x, 0.09, z], [0.93, 0.21, 0.31], '#fff5d8', 'stone', [0, a, 0])
  }
}

function mosaic() {
  const geo = new T.BufferGeometry(),
    vertices: number[] = [],
    colors: number[] = []
  const point = (a: number, r: number) => [Math.sin(a) * r, 0.067, Math.cos(a) * r]
  for (let i = 0; i < 16; i++) {
    const a = (i * tau) / 16,
      tip = point(a, i % 4 === 0 ? 7.6 : i % 2 ? 5 : 6.5)
    for (const side of [-1, 1]) {
      vertices.push(...point(a, 3.45), ...point(a + side * 0.19, 4.1), ...tip)
      const c = new T.Color(side === 1 ? '#96623e' : '#fce5ac')
      for (let j = 0; j < 3; j++) colors.push(c.r, c.g, c.b)
    }
  }
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  return geo
}

// Project UVs in courtyard coordinates so the brick courses line up across junctions.
function paving() {
  const geometry = new T.BufferGeometry(),
    vertices: number[] = [],
    uv: number[] = []
  function point(x: number, z: number, y: number) {
    vertices.push(x, y, z)
    uv.push(x / 6, -z / 6)
  }
  campusPaths.forEach(({ x, z, width, length }, i) => {
    const l = x - width / 2,
      r = x + width / 2,
      t = z - length / 2,
      b = z + length / 2,
      y = 0.031 + i * 0.002
    point(l, t, y)
    point(l, b, y)
    point(r, b, y)
    point(l, t, y)
    point(r, b, y)
    point(r, t, y)
  })
  for (let i = 0; i < 128; i++) {
    point(0, 0, 0.061)
    for (const a of [(i * tau) / 128, ((i + 1) * tau) / 128]) point(plazaRadius * Math.sin(a), plazaRadius * Math.cos(a), 0.061)
  }
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.computeVertexNormals()
  return geometry
}

export function CampusGround() {
  const [grass, path, rose] = useMemo(() => {
    const lawn = new T.PlaneGeometry(340, 340).rotateX(-Math.PI / 2)
    const uv = lawn.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 47, uv.getY(i) * 47)
    return [lawn, paving(), mosaic()]
  }, [])
  return (
    <>
      <mesh geometry={grass} material={finish('grass')} receiveShadow />
      <mesh geometry={path} material={finish('paving')} receiveShadow />
      <mesh geometry={rose} receiveShadow>
        <meshStandardMaterial vertexColors side={T.DoubleSide} />
      </mesh>
      {[4.05, 7.75, 7.97, 11.48].map((r, i) => (
        <mesh key={r} position-y={0.069} rotation-x={-Math.PI / 2} receiveShadow>
          <ringGeometry args={[r, r + 0.105, 128]} />
          <meshStandardMaterial color={i === 2 ? '#ffe8b4' : '#966441'} />
        </mesh>
      ))}
    </>
  )
}
