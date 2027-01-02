'use client'

import { Environment, Lightformer } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as T from 'three'
import { worldFrame } from '@/lib/playground/store'
import { beds, trees } from '@/lib/playground/collision'
import type { LightingMode } from './PlaygroundClient'
import { CampusKit, tau } from './campusKit'
import { randomSequence } from './campusMaterials'

const hourIST = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hourCycle: 'h23' })
function period(mode: LightingMode) {
  if (mode !== 'Auto IST') return mode
  const hour = Number(hourIST.format(Date.now()))
  return hour < 6 || hour >= 19 ? 'Twilight' : hour >= 17 ? 'Sunset' : 'Morning'
}
const palette = {
  Morning: ['#1468b6', '#6bbdf1', '#ffefca', '#c8e2f6', '#fff0d3', '#cceaff'],
  Sunset: ['#484992', '#ed9187', '#ffc975', '#edb7a1', '#ffbc73', '#ffd7c5'],
  Twilight: ['#11183e', '#353876', '#a67099', '#686699', '#adbfff', '#a6bcff'],
}
const skyVertex = `
varying vec3 direction;
void main(){
  direction=position;
  gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);
  gl_Position.z=gl_Position.w;
}`
const skyFragment = `
varying vec3 direction;
uniform vec3 highSky, midSky, lowSky, sun;
uniform float dark;
void main(){
  vec3 ray=normalize(direction);
  vec3 col=mix(lowSky,midSky,smoothstep(-.04,.28,ray.y));
  col=mix(col,highSky,smoothstep(.11,.57,ray.y));
  float d=max(dot(ray,normalize(sun)),0.);
  col+=vec3(1.,.76,.39)*(pow(d,22.)*.45+pow(d,440.)+4.*smoothstep(.9991,.9994,d))*(1.-dark);
  gl_FragColor=vec4(col,1.);
  #include <colorspace_fragment>
}`

function atmosphere() {
  const k = new CampusKit()
  for (let i = 0; i < 26; i++) {
    const angle = (tau * i) / 26,
      height = 17 + 12 * k.rand()
    for (let j = 0; j < 8; j++) {
      k.add(
        'crown',
        [Math.sin(angle) * 88 + j * 2.2, height + Math.sin(j * 0.45) * 3, Math.cos(angle) * 88],
        [8 + k.rand()*4, 3 + k.rand() * 6, 8],
        j%2?'#fffdf6':'#fff5e6'
      )
      k.add('crown',[Math.sin(angle)*88+j*2.3,height-1.9,Math.cos(angle)*88],[10,2+k.rand(),7],j%2?'#ffdebf':'#ffd4b6')
    }
  }
  k.build()
  k.root.traverse((o) => {
    o.castShadow = o.receiveShadow = false
  })
  return k
}

function motes() {
  const rand = randomSequence(46)
  const origin = Array.from({ length: 385 }, (_, i) => {
    const [x, z] = i < 145 ? trees[(i % 6) * 4 + 1] : beds[i % beds.length]
    return [x + rand() * 6 - 3, z + rand() * 6 - 3, rand() * tau]
  })
  const buffer = new T.BufferAttribute(new Float32Array(origin.length * 3), 3)
  return { origin, buffer }
}

export function CampusSky({ kit, mode, calm }: { kit: CampusKit; mode: LightingMode; calm: boolean }) {
  const sun = useRef<T.DirectionalLight>(null!),
    hemi = useRef<T.HemisphereLight>(null!)
  const birds = useRef<T.Group>(null!),
    points = useRef<T.PointsMaterial>(null!)
  const sky = useMemo(() => {
    const current = period(mode)
    const colors = palette[current].map((c) => new T.Color(c))
    const uniforms = {
      highSky: { value: colors[0] },
      midSky: { value: colors[1] },
      lowSky: { value: colors[2] },
      sun: { value: new T.Vector3() },
      dark: { value: 0 },
    }
    return { colors, uniforms, target: new T.Object3D(), temp: new T.Color(), t: 0, check: 0, current, dusk: 0, dark: 0, mode }
  }, [])
  const clouds = useMemo(atmosphere, [])
  useEffect(() => () => clouds.dispose(), [clouds])
  const { origin, buffer } = useMemo(motes, [])
  useFrame(({ scene, clock }, dt) => {
    if (sky.mode !== mode || clock.elapsedTime >= sky.check) {
      sky.current = period(mode)
      sky.mode = mode
      sky.check = clock.elapsedTime + 30
    }
    const fade = 1 - Math.exp(-dt * 2),
      active = sky.current
    sky.t += Math.min(dt, 0.08) * (calm ? 0.18 : 1)
    sky.dusk = T.MathUtils.lerp(sky.dusk, active === 'Morning' ? 0 : 1, fade)
    sky.dark = T.MathUtils.lerp(sky.dark, active === 'Twilight' ? 1 : 0, fade)
    const { dark, dusk, t, colors, target } = sky
    for (let i = 0; i < colors.length; i++) colors[i].lerp(sky.temp.set(palette[active][i]), fade)
    const p = worldFrame.local?.position
    if (p) {
      target.position.x += (p[0] - target.position.x) * fade
      target.position.z += (p[2] - target.position.z) * fade
    }
    sky.uniforms.sun.value.set(-26 + dusk * 8, 46 - 36 * dusk + dark * 25, -19 - 17 * dusk)
    sky.uniforms.dark.value = dark
    sun.current.position.copy(target.position).add(sky.uniforms.sun.value)
    sun.current.color.copy(colors[4])
    sun.current.intensity = 2.26 - 0.52 * dusk - 1.28 * dark
    hemi.current.color.copy(colors[5])
    hemi.current.intensity = 1.28 - 0.49 * dark
    scene.fog?.color.copy(colors[3])
    scene.environmentIntensity = 0.49 - 0.33 * dark
    kit.wind.value = t * 1.2
    kit.mats.window.emissiveIntensity = 0.085 + 0.94 * dusk + 0.66 * dark
    kit.mats.neon.emissiveIntensity = 0.57 + 1.1 * dusk + 0.38 * dark
    kit.mats.glow.emissiveIntensity = 0.3 + 2 * dusk + dark
    kit.halo.opacity = 0.23 + dusk * 0.55 + dark * 0.2
    clouds.root.rotation.y = t * 0.004
    birds.current.rotation.y = t * 0.12
    birds.current.children.forEach((bird, i) => {
      bird.rotation.z = 0.16 * Math.sin(t * 2 + i)
      bird.position.y = 14 + Math.sin(t + i) * 2 + i * 0.68
    })
    points.current.opacity = 0.42 + 0.58 * dusk
    points.current.size = 0.083 + 0.047 * dusk
    origin.forEach(([x, z, phase], i) => {
      const fall = i < 145
      if (i > 305 && dusk < 0.05) {
        buffer.setXYZ(i, x, -2, z)
        return
      }
      buffer.setXYZ(
        i,
        x + Math.sin(t * 0.67 + phase) * 0.76,
        fall ? 6 - ((phase + t * 0.62) % 6) : 0.52 + Math.sin(t + phase) * 0.36 + (i % 5) * 0.25,
        z + Math.cos(t * 0.59 + phase) * 0.6
      )
    })
    buffer.needsUpdate = true
  })
  const colors = useMemo(
    () => new Float32Array(origin.flatMap((_, i) => (i < 145 ? [1, 0.36, 0.41] : [1, 0.82, 0.18]))),
    [origin]
  )
  return (
    <>
      <Environment resolution={256} frames={1}>
        <Lightformer position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={26} intensity={2.2} color="#87ceff" />
        <Lightformer position={[-5, 8, -4]} target={[0, 0, 0]} form="circle" scale={4} intensity={9} color="#ffcf89" />
        <Lightformer position={[0, -5, 0]} rotation-x={-Math.PI / 2} scale={25} intensity={0.95} color="#ffe6bb" />
      </Environment>
      <mesh frustumCulled={false} renderOrder={-5}>
        <sphereGeometry args={[1, 40, 24]} />
        <shaderMaterial
          uniforms={sky.uniforms}
          vertexShader={skyVertex}
          fragmentShader={skyFragment}
          side={T.BackSide}
          depthWrite={false}
        />
      </mesh>
      <fog attach="fog" args={['#c8e2f6', 36, 143]} />
      <primitive object={sky.target} />
      <hemisphereLight ref={hemi} groundColor="#b6996c" />
      <directionalLight
        ref={sun}
        target={sky.target}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-40}
        shadow-camera-right={40}
        shadow-camera-top={40}
        shadow-camera-bottom={-40}
        shadow-camera-far={128}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
      />
      <directionalLight position={[14, 11, 17]} intensity={0.55} color="#fae4c0" />
      <primitive object={clouds.root} />
      <group ref={birds}>
        {Array.from({ length: 7 }, (_, i) => (
          <group key={i} position={[i * 2 - 6, 15, -26 - i * 1.6]}>
            {[-1, 1].map((s) => (
              <mesh key={s} position={[0, 0, s * 0.29]} rotation-x={s * 1.26}>
                <coneGeometry args={[0.112, 0.75, 4]} />
                <meshBasicMaterial color="#424455" />
              </mesh>
            ))}
          </group>
        ))}
      </group>
      <points frustumCulled={false}>
        <bufferGeometry>
          <primitive object={buffer} attach="attributes-position" />
          <bufferAttribute attach="attributes-color" args={[colors, 3]} />
        </bufferGeometry>
        <pointsMaterial ref={points} vertexColors transparent depthWrite={false} toneMapped={false} />
      </points>
    </>
  )
}
