'use client'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Environment, Lightformer, RoundedBox } from '@react-three/drei'
import { CanvasTexture, SRGBColorSpace, RepeatWrapping, type Group, type MeshBasicMaterial } from 'three'
import { stations } from '@/lib/playground/collision'
import { lounge } from '@/lib/playground/seats'
const cyan = '#52fff3',
  pink = '#ff71bb',
  gold = '#ffc05a',
  ink = '#171838',
  teal = '#175061'
function paint(label: string, tint: string) {
  const el = document.createElement('canvas')
  el.width = 1024
  el.height = label ? 256 : 1024
  const c = el.getContext('2d')!
  c.fillStyle = ink
  c.fillRect(0, 0, 1024, 1024)
  if (label) {
    c.lineWidth = 7
    c.strokeStyle = tint
    c.strokeRect(10, 10, 1004, 236)
    c.font = '900 96px sans-serif'
    c.textAlign = 'center'
    c.fillStyle = tint
    c.shadowBlur = 16
    c.shadowColor = tint
    c.fillText(label.toUpperCase(), 512, 163, 930)
  } else
    for (let i = 0; i < 64; i++) {
      const x = (i % 8) * 128,
        y = Math.floor(i / 8) * 128
      c.fillStyle = (i + Math.floor(i / 8)) % 2 ? '#242755' : '#32335e'
      c.fillRect(x + 1, y + 1, 126, 126)
      if (i % 3 === 0) {
        c.fillStyle = [cyan, pink, gold][(i % 5) % 3]
        c.beginPath()
        for (let j = 0; j < 8; j++) {
          const a = (j * Math.PI) / 4,
            r = j % 2 ? 4 : 24
          c.lineTo(x + 64 + r * Math.sin(a), y + 64 + r * Math.cos(a))
        }
        c.fill()
      }
    }
  const texture = new CanvasTexture(el)
  texture.colorSpace = SRGBColorSpace
  if (!label) {
    texture.wrapS = texture.wrapT = RepeatWrapping
    texture.repeat.set(4.5, 3.5)
    texture.anisotropy = 4
  }
  return texture
}
function usePaint(label: string, color: string) {
  const t = useMemo(() => paint(label, color), [label, color])
  useEffect(() => () => t.dispose(), [t])
  return t
}
function Sign({ title, color, width = 3.4 }: { title: string; color: string; width?: number }) {
  const map = usePaint(title, color)
  return (
    <mesh>
      <planeGeometry args={[width, width / 4]} />
      <meshBasicMaterial map={map} toneMapped={false} />
    </mesh>
  )
}
function block(x: number, y: number, z: number, w: number, h: number, d: number, color: string, lit = false) {
  return (
    <mesh position={[x, y, z]}>
      <boxGeometry args={[w, h, d]} />
      {lit ? <meshBasicMaterial color={color} toneMapped={false} /> : <meshStandardMaterial color={color} />}
    </mesh>
  )
}
function Station({ i, calm }: { i: number; calm: boolean }) {
  const [name, x, z, yaw] = stations[i],
    color = [cyan, gold, pink][i % 3],
    mat = useRef<MeshBasicMaterial>(null),
    root = useRef<Group>(null)
  useFrame(({ clock, camera }) => {
    if (mat.current) mat.current.opacity = calm ? 0.8 : 0.72 + 0.24 * Math.sin(clock.elapsedTime * 2 + i)
    if (root.current)
      root.current.visible = Math.hypot(camera.position.x - x, camera.position.z - z) > 1.45 || camera.position.y > 4.2
  })
  const table = i === 1 || i === 3 || i === 7
  return (
    <group position={[x, 0, z]} rotation-y={yaw} ref={root}>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.078, 2]}>
        <ringGeometry args={[1.07, 1.2, 48]} />
        <meshBasicMaterial ref={mat} color={color} transparent toneMapped={false} />
      </mesh>
      {block(0, 0.56, 0, 3, 1.12, 1.4, teal)}
      {block(0, 1.16, 0, 3.4, 0.12, 1.7, color, true)}
      {[-1, 1].map((side) => (
        <group key={side}>
          {block(side * 1.54, 1.85, -0.5, 0.13, 3.7, 0.52, ink)}
          {block(side * 1.54, 1.9, -0.22, 0.045, 3.7, 0.04, color, true)}
        </group>
      ))}
      <group position={[0, 3.53, -0.15]}>
        <Sign title={name} color={color} />
      </group>
      <group position={[0, table ? 1.58 : 2.14, table ? 0.12 : -0.22]} rotation-x={table ? -0.86 : -0.14}>
        {block(0, 0, 0, i === 6 ? 3 : 2.87, 1.72, 0.17, ink)}
        {i === 1 || i === 4 ? (
          Array.from({ length: i === 1 ? 42 : 16 }, (_, j) => {
            const n = i === 1 ? 7 : 4
            return (
              <mesh
                key={j}
                position={[((j % n) - (n - 1) / 2) * 0.36, (Math.floor(j / n) - (i === 1 ? 2.5 : 1.5)) * 0.26, 0.1]}
              >
                {i === 1 ? <circleGeometry args={[0.108, 16]} /> : <planeGeometry args={[0.29, 0.21]} />}
                <meshBasicMaterial color={[gold, pink, teal, cyan][(j * j + (j % 5)) % 4]} />
              </mesh>
            )
          })
        ) : i === 2 ? (
          [0, 1, 2].map((j) => (
            <group key={j}>
              {block(j - 0.98, 0, 0.1, 0.04, 1.57, 0.03, cyan, true)}
              {block(j - 0.81, j * 0.32 - 0.36, 0.15, 0.21, 0.36, 0.1, [gold, cyan, pink][j], true)}
            </group>
          ))
        ) : (
          <group position-z={0.11}>
            <Sign width={2.65} title={['READY ?', '', '', 'A   ×   B', '', 'A B C', 'SKETCH', '★  ★  ★'][i]} color={color} />
          </group>
        )}
      </group>
      {!table && (
        <>
          {block(0, 1.25, 0.59, 3.05, 0.14, 0.62, ink)}
          {[-1, -0.45, 0.45, 1].map((k) => (
            <mesh key={k} position={[k, 1.36, 0.6]}>
              <sphereGeometry args={[0.115, 12, 8]} />
              <meshStandardMaterial color={k < 0 ? pink : gold} />
            </mesh>
          ))}
        </>
      )}
    </group>
  )
}
function Wall({ side }: { side: number }) {
  const ref = useRef<Group>(null),
    angle = (side * Math.PI) / 2,
    w = side % 2 ? 28 : 36,
    d = side % 2 ? 18 : 14
  useFrame(({ camera }) => {
    if (ref.current)
      ref.current.visible = camera.position.x * Math.sin(angle) + camera.position.z * Math.cos(angle) > -d + 0.2
  })
  return (
    <group ref={ref} rotation-y={angle}>
      <group position-z={-d}>
        {block(0, 4.5, 0, w, 9, 0.14, ink)}
        {Array.from({ length: w / 4 }, (_, i) => (
          <group key={i} position-x={4 * i - w / 2 + 2}>
            {block(0, 4.5, 0.11, 3.89, 8.6, 0.06, i % 2 ? teal : '#233455')}
            {side === 2 && i !== 4 ? (
              <group position-z={0.21}>
                <mesh position-y={5}>
                  <circleGeometry args={[1.45, 32, 0, Math.PI]} />
                  <meshBasicMaterial color={gold} />
                </mesh>
                {block(0, 3.25, 0, 2.9, 3.5, 0.04, '#ffa993', true)}
                {block(0, 4, 0.03, 0.09, 4.9, 0.1, ink)}
              </group>
            ) : (
              i % 2 === 0 && (
                <group position={[0, 5.7, 0.19]}>
                  <Sign title={['Power up', 'Next level', 'Play fair', 'Team up'][side]} color={i % 4 ? gold : pink} />
                </group>
              )
            )}
          </group>
        ))}
        {[0.36, 7.8, 8.18].map((y, i) => (
          <group key={y}>{block(0, y, 0.25, w, 0.095, 0.13, [cyan, pink, gold][i], true)}</group>
        ))}
        {side === 2 && (
          <>
            {block(0, 2, 0.33, 4, 4, 0.18, '#075045')}
            {[-1, 1].map((s) => (
              <group key={s}>{block(s * 2, 2, 0.46, 0.09, 4, 0.1, '#61ff9b', true)}</group>
            ))}
            <group position={[0, 4.2, 0.48]}>
              <Sign title="← Exit to Courtyard" width={5} color="#61ff9b" />
            </group>
          </>
        )}
      </group>
    </group>
  )
}
export function GameZoneInterior({ calm }: { calm: boolean }) {
  const floor = usePaint('', ink)
  return (
    <>
      <color attach="background" args={[ink]} />
      <hemisphereLight intensity={1.55} groundColor="#968acf" />
      <directionalLight position={[3, 8, 6]} intensity={1.7} />
      <Environment resolution={64} frames={1}>
        <Lightformer position={[0, 6, -4]} rotation-x={Math.PI / 2} scale={[25, 2, 1]} color={cyan} intensity={3} />
        <Lightformer position={[0, 4, 9]} rotation-y={Math.PI} scale={[20, 1, 1]} color={pink} intensity={4} />
      </Environment>
      <mesh rotation-x={-Math.PI / 2} position-y={0.05}>
        <planeGeometry args={[36, 28]} />
        <meshStandardMaterial map={floor} metalness={0.32} roughness={0.29} />
      </mesh>
      {block(0, 0.067, 12.65, 4, 0.03, 2, '#61ff9b', true)}
      {block(0, 9, 0, 36, 0.25, 28, ink)}
      {[0, 1, 2, 3].map((i) => (
        <Wall side={i} key={i} />
      ))}
      {[-12, -6, 0, 6, 12].map((z) => (
        <group key={z} position-z={z}>
          {block(0, 8.65, 0, 36, 0.58, 0.48, teal)}
          {block(0, 8.33, 0, 36, 0.05, 0.15, cyan, true)}
          {[-12, -4, 4, 12].map((x) => (
            <group key={x}>
              {block(x, 7.78, 0, 0.04, 1.2, 0.04, ink)}
              <mesh position={[x, 7.12, 0]}>
                <sphereGeometry args={[0.35, 14, 10]} />
                <meshBasicMaterial color={gold} toneMapped={false} />
              </mesh>
            </group>
          ))}
        </group>
      ))}
      {stations.map(([name], i) => (
        <Station key={name} i={i} calm={calm} />
      ))}
      {lounge.map((s, i) => (
        <group key={s.seatId} position={[s.position[0], 0, s.position[2]]}>
          {i < 3 ? (
            <>
              <RoundedBox args={[1.29, 0.51, 1.18]} radius={0.16} position-y={0.31}>
                <meshStandardMaterial color="#755ace" />
              </RoundedBox>
              <RoundedBox args={[1.29, 1, 0.28]} radius={0.12} position={[0, 0.8, 0.55]}>
                <meshStandardMaterial color={pink} />
              </RoundedBox>
            </>
          ) : (
            <mesh scale={[0.76, 0.47, 0.76]} position-y={0.12}>
              <sphereGeometry />
              <meshStandardMaterial color={i === 3 ? pink : gold} />
            </mesh>
          )}
        </group>
      ))}
      {block(6, 0.32, 2.65, 2.35, 0.59, 1.1, teal)}
      {block(6, 0.64, 2.65, 2.4, 0.06, 1.11, gold, true)}
      {[-16.5, 16.5].flatMap((x) =>
        [-12, 12].map((z) => (
          <group key={`${x}:${z}`} position={[x, 0, z]}>
            <mesh position-y={0.58}>
              <cylinderGeometry args={[0.7, 0.48, 1.1, 12]} />
              <meshStandardMaterial color={pink} />
            </mesh>
            {block(0, 1.8, 0, 0.2, 2, 0.2, gold)}
            {Array.from({ length: 9 }, (_, i) => (
              <group key={i} rotation-y={i * 2.4}>
                <mesh position={[0.67, 2.6, 0]} rotation-z={0.38 + (i % 3) * 0.4} scale={[1.2, 0.125, 0.37]}>
                  <sphereGeometry args={[1, 10, 6]} />
                  <meshStandardMaterial color={i % 2 ? '#37b691' : '#258470'} />
                </mesh>
              </group>
            ))}
          </group>
        ))
      )}
    </>
  )
}
