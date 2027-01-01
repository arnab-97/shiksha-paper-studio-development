import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { Point } from '@/lib/playground/types'
import { canvasMap, finish, radial, randomSequence } from './campusMaterials'

export const tau = Math.PI * 2
export const wood = '#ae6a3d',
  steel = '#384446',
  cream = '#ffecc9',
  gold = '#eeb95f'
const shapes = {
  box: new T.BoxGeometry(),
  bevel: new RoundedBoxGeometry(1, 1, 1, 1, 0.09),
  post: new T.CylinderGeometry(0.5, 0.5, 1, 10),
  taper: new T.CylinderGeometry(0.32, 0.5, 1, 10),
  cone: new T.ConeGeometry(0.5, 1, 8),
  disk: new T.CylinderGeometry(0.5, 0.5, 1, 48),
  leaf: new T.IcosahedronGeometry(0.5, 0),
  crown: new T.DodecahedronGeometry(0.5, 1),
  hoop: new T.TorusGeometry(0.5, 0.042, 5, 20),
  plane: new T.PlaneGeometry(),
  flag: new T.ConeGeometry(0.5, 1, 3),
  arch: new T.TorusGeometry(0.5, 0.047, 5, 14, Math.PI),
}
type Shape = keyof typeof shapes
const materials = () => ({
  plain: new T.MeshStandardMaterial({ roughness: 0.88 }),
  foliage: new T.MeshStandardMaterial({ roughness: 1, flatShading: true }),
  oak: finish('oak'),
  iron: finish('iron'),
  stone: finish('stone'),
  tile: finish('tile'),
  brick: finish('brick'),
  plaid: finish('plaid'),
  window: new T.MeshStandardMaterial({ color: '#94cce2', metalness: 0.55, roughness: 0.19, emissive: '#ffb353' }),
  glow: new T.MeshStandardMaterial({ emissive: '#ffd57a', emissiveIntensity: 0.65 }),
  neon: new T.MeshStandardMaterial({ roughness: 0.25 }),
  shade: new T.MeshBasicMaterial({ map: radial(false), transparent: true, opacity: 0.74, depthWrite: false }),
  glass: new T.MeshStandardMaterial({
    color: '#97edf3',
    metalness: 0.44,
    roughness: 0.13,
    transparent: true,
    opacity: 0.23,
    depthWrite: false,
  }),
})
type Surface = keyof ReturnType<typeof materials>
type Entry = { matrix: T.Matrix4; color: T.Color }

// Build once in landmark-local coordinates. Each shape/finish pair becomes one instanced draw.
export class CampusKit {
  root = new T.Group()
  rand = randomSequence(214)
  mats = materials()
  halo = new T.SpriteMaterial({ map: radial(true), blending: T.AdditiveBlending, transparent: true, depthWrite: false })
  wind = { value: 0 }
  private origin = new T.Matrix4()
  private batches = new Map<string, { shape: Shape; surface: Surface; items: Entry[] }>()
  private scratch = new T.Object3D()
  private owned: { dispose(): void }[] = []

  constructor() {
    this.mats.foliage.onBeforeCompile = (shader) => {
      shader.uniforms.breeze = this.wind
      shader.vertexShader =
        'uniform float breeze;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        float phase = instanceMatrix[3].x + instanceMatrix[3].z * .32;
        transformed.x += .028 * sin(breeze + phase + position.y) * (position.y+.55);
      `
        )
    }
    this.mats.neon.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        'totalEmissiveRadiance *= diffuseColor.rgb;'
      )
    }
    this.mats.neon.emissive.set('#ffffff')
    this.owned.push(
      this.halo,
      this.halo.map!,
      this.mats.shade.map!,
      this.mats.plain,
      this.mats.foliage,
      this.mats.window,
      this.mats.glow,
      this.mats.neon,
      this.mats.shade,
      this.mats.glass
    )
  }
  at(x: number, z: number, yaw: number, build: () => void) {
    const parent = this.origin
    this.origin = parent.clone().multiply(new T.Matrix4().makeRotationY(yaw).setPosition(x, 0, z))
    build()
    this.origin = parent
  }
  add(shape: Shape, p: Point, size: Point, color: string, surface: Surface = 'plain', rot: Point = [0, 0, 0]) {
    const node = this.scratch
    node.position.fromArray(p)
    node.scale.fromArray(size)
    node.rotation.set(...rot, 'YXZ')
    node.updateMatrix()
    this.record(shape, surface, color)
  }
  private record(shape: Shape, surface: Surface, color: string) {
    const key = shape + surface
    let batch = this.batches.get(key)
    if (!batch) {
      batch = { shape, surface, items: [] }
      this.batches.set(key, batch)
    }
    batch.items.push({ matrix: this.origin.clone().multiply(this.scratch.matrix), color: new T.Color(color) })
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, color = wood, surface: Surface = 'oak', yaw = 0) {
    this.add('box', [x, y, z], [w, h, d], color, surface, [0, yaw, 0])
  }
  post(x: number, y: number, z: number, w: number, h: number, color = steel, surface: Surface = 'iron') {
    this.add('post', [x, y, z], [w, h, w], color, surface)
  }
  line(a: Point, b: Point, width: number, color = steel, surface: Surface = 'iron') {
    const delta = new T.Vector3(...b).sub(new T.Vector3(...a)),
      node = this.scratch
    node.position.fromArray(a).addScaledVector(delta, 0.5)
    node.scale.set(width, delta.length(), width)
    node.quaternion.setFromUnitVectors(T.Object3D.DEFAULT_UP, delta.normalize())
    node.updateMatrix()
    this.record('post', surface, color)
  }
  ao(x: number, z: number, w: number, d: number, y = 0.078) {
    this.add('plane', [x, y, z], [w, d, 1], 'white', 'shade', [-Math.PI / 2, 0, 0])
  }
  light(x: number, y: number, z: number, size = 2) {
    const sprite = new T.Sprite(this.halo)
    sprite.position.set(x, y, z).applyMatrix4(this.origin)
    sprite.scale.setScalar(size)
    this.root.add(sprite)
  }
  sign(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    lines: string[],
    bg = '#215048',
    color = cream,
    yaw = 0,
    flat = false
  ) {
    const map = canvasMap(1024, Math.round((1024 * h) / w), (g) => {
      const height = g.canvas.height
      g.fillStyle = bg
      g.fillRect(0, 0, 1024, height)
      const arcade = lines[0] === 'GAME ZONE'
      for (const [i, tint] of (arcade ? ['#ff9a52', '#a67afa', '#7dfff9'] : [color]).entries()) {
        const m = 10 + i * 13
        g.beginPath()
        g.roundRect(m, m, 1024 - m * 2, height - m * 2, arcade ? 42 : 9)
        g.lineWidth = arcade ? 7 : 4
        g.strokeStyle = tint
        g.stroke()
      }
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      lines.forEach((line, i) => {
        const size = Math.min((height * 0.72) / lines.length, 1600 / Math.max(1, line.length))
        g.font = '900 ' + size + 'px system-ui'
        g.fillStyle = color
        if (arcade) {
          g.shadowColor = '#ff9543'
          g.shadowBlur = 18
        }
        g.fillText(line, 512, (height * (i + 0.5)) / lines.length, arcade ? 880 : 947)
      })
    })
    const mat = new T.MeshBasicMaterial({ map, toneMapped: false })
    const mesh = new T.Mesh(shapes.plane, mat)
    mesh.scale.set(w, h, 1)
    mesh.position.set(x, y, z)
    mesh.rotation.set(flat ? -Math.PI / 2 : 0, yaw, 0, 'YXZ')
    mesh.applyMatrix4(this.origin)
    this.root.add(mesh)
    this.owned.push(mat, map)
  }
  build() {
    for (const { shape, surface, items } of this.batches.values()) {
      const mesh = new T.InstancedMesh(shapes[shape], this.mats[surface], items.length)
      items.forEach(({ matrix, color }, i) => {
        mesh.setMatrixAt(i, matrix)
        mesh.setColorAt(i, color)
      })
      mesh.receiveShadow = surface !== 'shade'
      mesh.castShadow = !['shade', 'neon', 'glow', 'glass', 'window'].includes(surface) && shape !== 'leaf'
      this.root.add(mesh)
      this.owned.push(mesh)
    }
    this.batches.clear()
    return this
  }
  dispose() {
    for (const resource of this.owned) resource.dispose()
  }
}

export function bench(k: CampusKit, x: number, z: number, yaw: number, curve = 0) {
  k.at(x, z, yaw, () => {
    k.ao(0, 0, 5, 2)
    for (let i = -1; i <= 1; i++)
      k.at(i * 1.12, Math.abs(i) * curve, -i * curve * 1.8, () => {
        for (let j = 0; j < 4; j++) k.box(0, 0.55, j * 0.17 - 0.25, 1.12, 0.085, 0.15, '#ffcf99')
        for (let j = 0; j < 3; j++) k.box(0, 0.77 + j * 0.18, -0.31, 1.12, 0.145, 0.08, '#fbc08c')
        for (const a of [-1, 1]) k.post(0, 0.29, a * 0.24, 0.1, 0.56)
        k.post(0, 0.82, -0.32, 0.08, 0.8)
        if (i) k.add('arch', [i * 0.47, 0.56, 0], [0.64, 0.64, 0.7], steel, 'iron', [0, Math.PI / 2, 0])
      })
  })
}

export function garland(k: CampusKit, a: Point, b: Point, n: number, flags = false) {
  let prev = a
  for (let i = 1; i <= n; i++) {
    const t = i / n,
      p: Point = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(Math.PI * t) * 0.68, a[2] + (b[2] - a[2]) * t]
    k.line(prev, p, 0.035)
    const [x, y, z] = p
    if (flags)
      k.add('flag', [x, y - 0.32, z], [0.72, 0.65, 0.08], ['#ef7854', '#ffd15b', '#53d6bf', '#a78df4'][i % 4], 'foliage', [
        Math.PI,
        0,
        0,
      ])
    else k.add('crown', [x, y - 0.1, z], [0.16, 0.22, 0.16], '#ffeaad', 'glow')
    prev = p
  }
}
