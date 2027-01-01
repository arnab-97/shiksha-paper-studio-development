'use client'

import * as T from 'three'
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { pondRadius } from '@/lib/playground/collision'
import { finish } from './campusMaterials'
import { tau } from './campusKit'

function pond() {
  const geometry = new T.CircleGeometry(1, 128).rotateX(-Math.PI / 2)
  const pos = geometry.attributes.position
  for (let i = 1; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i),
      r = pondRadius(Math.atan2(z, x))
    pos.setXYZ(i, x * 7 * r, 0, z * 5 * r)
  }
  return geometry
}
function spray(a: number, t: number, high: boolean, out: T.Vector3) {
  const r = (high ? 1.12 : 2.88) * t
  return out.set(
    Math.sin(a) * r,
    (high ? 3.19 : 2.18) + 4 * t * (1 - t) * (high ? 2.28 : 1.28) - t * (high ? 1 : 1.36),
    Math.cos(a) * r
  )
}

export function CampusWater({ calm }: { calm: boolean }) {
  const time = useRef(0),
    fish = useRef<T.Group>(null!),
    rings = useRef<T.Group>(null!)
  const water = finish('water')
  const lake = useMemo(pond, [])
  const drops = useMemo(() => new T.BufferAttribute(new Float32Array(264 * 3), 3), [])
  const streams = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) => {
        const path = new T.CatmullRomCurve3(
          Array.from({ length: 16 }, (_, j) => spray((i * tau) / 12, j / 15, i % 3 === 0, new T.Vector3()))
        )
        return new T.TubeGeometry(path, 24, i % 3 === 0 ? 0.051 : 0.034, 5, false)
      }),
    []
  )
  const temp = useMemo(() => new T.Vector3(), [])
  useFrame((_, delta) => {
    const t = (time.current += Math.min(0.06, delta) * (calm ? 0.23 : 1))
    water.map!.offset.set(t * 0.029, t * 0.04)
    water.bumpMap!.offset.set(-t * 0.056, t * 0.104)
    water.roughnessMap!.offset.y = -t * 0.08
    fish.current.children.forEach((f, i) => {
      const a = t * (0.21 + i * 0.024) + (i * tau) / 7,
        r = 2 + i * 0.42
      f.position.set(Math.sin(a) * r, 0.112, Math.cos(a) * r * 0.69)
      f.rotation.y = Math.atan2(Math.cos(a), -0.69 * Math.sin(a)) + 0.15 * Math.sin(t * 3 + i)
    })
    rings.current.children.forEach((ring, i) => {
      const phase = (t * 0.56 + i / 3) % 1
      ring.scale.setScalar((i < 3 ? 3.06 : 1.65) * phase)
      ;((ring as T.Mesh).material as T.MeshBasicMaterial).opacity = (1 - phase) * 0.67
    })
    for (let i = 0; i < drops.count; i++) {
      const u = (t * 0.76 + i * 0.618) % 1
      spray((i * tau) / 12, u, i % 3 === 0, temp)
      const spread = i < 180 ? 0.072 : 0.28
      drops.setXYZ(i, temp.x + spread * Math.cos(i), temp.y + spread * Math.sin(i), temp.z + spread * Math.sin(i * 2))
    }
    drops.needsUpdate = true
  })
  return (
    <>
      {[
        [0.817, 3.07],
        [2.23, 1.42],
        [3.19, 0.72],
      ].map(([y, r]) => (
        <mesh key={y} position-y={y} rotation-x={-Math.PI / 2} material={water} receiveShadow>
          <circleGeometry args={[r, 72]} />
        </mesh>
      ))}
      <mesh position={[-14, 0.081, -30]} geometry={lake}>
        <meshStandardMaterial color="#1e6472" />
      </mesh>
      <mesh position={[-14, 0.14, -30]} geometry={lake} receiveShadow>
        <meshStandardMaterial
          map={water.map}
          bumpMap={water.bumpMap}
          roughnessMap={water.roughnessMap}
          bumpScale={0.2}
          metalness={0.28}
          transparent
          opacity={0.48}
          depthWrite={false}
        />
      </mesh>
      <group position={[-14, 0, -30]} ref={fish}>
        {Array.from({ length: 7 }, (_, i) => (
          <group key={i}>
            <mesh scale={[0.16, 0.025, 0.43]}>
              <sphereGeometry args={[1, 10, 6]} />
              <meshBasicMaterial color="#ff812e" />
            </mesh>
            <mesh position={[0, 0.014, 0.11]} scale={[0.14, 0.016, 0.09]}>
              <sphereGeometry args={[1, 8, 4]} />
              <meshBasicMaterial color="ivory" />
            </mesh>
            <mesh position-z={-0.43} rotation-x={Math.PI / 2}>
              <coneGeometry args={[0.16, 0.29, 3]} />
              <meshBasicMaterial color="#ff8f34" />
            </mesh>
          </group>
        ))}
      </group>
      {streams.map((geometry, i) => (
        <mesh key={i} geometry={geometry}>
          <meshStandardMaterial color="#abeaff" transparent opacity={0.54} roughness={0.14} depthWrite={false} />
        </mesh>
      ))}
      <points frustumCulled={false}>
        <bufferGeometry>
          <primitive object={drops} attach="attributes-position" />
        </bufferGeometry>
        <pointsMaterial size={0.084} transparent opacity={0.7} depthWrite={false} color="white" />
      </points>
      <group ref={rings}>
        {Array.from({ length: 9 }, (_, i) => (
          <mesh key={i} position={i < 3 ? [0, 0.84, 0] : i < 6 ? [-16, 0.159, -32] : [-11, 0.159, -27]} rotation-x={-Math.PI / 2}>
            <ringGeometry args={[0.982, 1, 64]} />
            <meshBasicMaterial transparent depthWrite={false} color="#d3ffff" />
          </mesh>
        ))}
      </group>
    </>
  )
}
