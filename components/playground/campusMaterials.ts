import * as T from 'three'

export function randomSequence(seed = 13) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}

export function canvasMap(w: number, h: number, paint: (g: CanvasRenderingContext2D) => void, color = true) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  paint(canvas.getContext('2d')!)
  const map = new T.CanvasTexture(canvas)
  if (color) map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

type Finish = 'stone' | 'paving' | 'grass' | 'brick' | 'tile' | 'oak' | 'iron' | 'plaid' | 'cloth' | 'water'
const colors = {
  stone: '#ede4cf',
  paving: '#736e5a',
  grass: '#689340',
  brick: '#dbbba1',
  tile: '#b95436',
  oak: '#cf9258',
  iron: '#899398',
  plaid: '#f7d4a0',
  cloth: '#efefef',
  water: '#277ca4',
}
const surfaces = new Map<Finish, T.MeshStandardMaterial>()

// Replaying the same seeded strokes keeps albedo, height and roughness in register.
export function finish(kind: Finish) {
  const existing = surfaces.get(kind)
  if (existing) return existing
  const maps = [0, 1, 2].map((channel) =>
    canvasMap(
      512,
      512,
      (g) => {
        const rand = randomSequence()
        const ink = (rgb: string, height: number, rough: number) => {
          const v = channel === 1 ? height : rough
          return channel ? 'rgb(' + v + ',' + v + ',' + v + ')' : rgb
        }
        g.fillStyle = ink(colors[kind], 60, 245)
        g.fillRect(0, 0, 512, 512)
        if (kind === 'paving' || kind === 'brick') {
          const brick = kind === 'brick',
            w = brick ? 128 : 64,
            h = brick ? 64 : 32
          for (let j = 0; j < 512 / h; j++)
            for (let i = -1; i < 512 / w; i++) {
              const x = i * w + ((j % 2) * w) / 2,
                y = j * h
              const tint = rand() * 12
              g.beginPath()
              g.roundRect(x + 1, y + 1, w - 2, h - 2, brick ? 2 : 6)
              g.fillStyle = ink(
                brick
                  ? 'hsl(' + (10 + rand() * 10) + ' 48% ' + (42 + tint) + '%)'
                  : 'hsl(' + (30 + rand() * 11) + ' 29% ' + (55 + tint) + '%)',
                190 + tint,
                175 + tint
              )
              g.fill()
              g.strokeStyle = ink('#f2ddb477', 125, 205)
              g.lineWidth = 1.8
              g.stroke()
              if (!brick && rand() < 0.26) {
                g.fillStyle = ink('#62753999', 81, 252)
                g.fillRect(x + rand() * 20, y - 1, rand() * 32, 2)
              }
            }
        }
        if (kind === 'grass') {
          g.fillStyle = ink('#c5e37522', 65, 250)
          g.fillRect(0, 0, 256, 512)
          for (let i = 0; i < 850; i++) {
            g.fillStyle = ink(i % 3 ? '#b8d86e55' : '#436c3566', 85, 242)
            g.beginPath()
            g.arc(rand() * 512, rand() * 512, rand() * 2, 0, Math.PI * 2)
            g.fill()
          }
        }
        if (kind === 'oak' || kind === 'iron' || kind === 'water' || kind === 'tile') {
          const tile = kind === 'tile',
            water = kind === 'water'
          for (let j = 0; j < 512; j++) {
            const wave = Math.sin((j * Math.PI) / 16),
              v = 120 + wave * 80
            g.strokeStyle = ink(
              tile
                ? 'hsl(15 59% ' + (45 + 9 * wave) + '%)'
                : water
                  ? j % 2
                    ? '#57dfc44d'
                    : '#90e1ff55'
                  : j % 2
                    ? '#60361930'
                    : '#fff8bd33',
              tile ? v : 95 + rand() * 70,
              water ? 40 + wave * 20 : 168 + wave * 28
            )
            g.beginPath()
            for (let x = 0; x <= 512; x += 8) {
              const y = j + (tile || kind === 'iron' ? 0 : Math.sin(x * 0.02454 + j * 0.03) * (water ? 9 : 3) + rand())
              if (tile) g.lineTo(y, x)
              else g.lineTo(x, y)
            }
            g.stroke()
          }
          if (tile || kind === 'oak') {
            g.fillStyle = ink('#49201377', 25, 238)
            for (let i = 0; i < 512; i += 128) g.fillRect(0, i, 512, 3)
          }
        }
        if (kind === 'plaid' || kind === 'cloth') {
          const plaid = kind === 'plaid'
          for (let j = 0; j < 512; j += plaid ? 64 : 4) {
            g.fillStyle = ink(plaid ? (j % 128 ? '#aa343995' : '#fffce988') : '#77777713', 118, 216)
            const w = plaid ? (j % 128 ? 29 : 7) : 1
            g.fillRect(0, j, 512, w)
            g.fillRect(j, 0, w, 512)
          }
        }
        for (let i = 0; i < 25000; i++) {
          const dark = rand() > 0.5
          g.fillStyle = ink(dark ? '#22181117' : '#fffbd819', dark ? 70 : 170, dark ? 185 : 222)
          g.fillRect(rand() * 512, rand() * 512, kind === 'grass' ? 1.8 : 1, kind === 'grass' ? 4 : 1)
        }
      },
      channel === 0
    )
  )
  for (const m of maps) m.wrapS = m.wrapT = T.RepeatWrapping
  const material = new T.MeshStandardMaterial({
    map: maps[0],
    bumpMap: maps[1],
    roughnessMap: maps[2],
    bumpScale: kind === 'paving' ? 0.13 : kind === 'grass' ? 0.018 : 0.055,
    metalness: kind === 'iron' ? 0.78 : kind === 'water' ? 0.32 : 0,
    roughness: kind === 'iron' ? 0.52 : 1,
  })
  if (kind === 'water') {
    material.onBeforeCompile = (shader) => {
      shader.vertexShader =
        'varying vec2 basinUv;\n' + shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n basinUv=uv;')
      shader.fragmentShader =
        'varying vec2 basinUv;\n' +
        shader.fragmentShader.replace(
          '#include <map_fragment>',
          `
        #include <map_fragment>
        float depthTint = smoothstep(0.04, 0.53, length(basinUv - .5));
        diffuseColor.rgb *= mix(vec3(.45,.68,1.1), vec3(1.,1.5,1.25), depthTint);
      `
        )
    }
  }
  surfaces.set(kind, material)
  return material
}

export function radial(halo: boolean) {
  return canvasMap(128, 128, (g) => {
    const gradient = g.createRadialGradient(64, 64, 0, 64, 64, 64)
    const tint = halo ? '255,217,131' : '38,29,17'
    for (const [r, a] of [
      [0, 1],
      [0.28, 0.58],
      [0.65, 0.18],
      [1, 0],
    ])
      gradient.addColorStop(r, 'rgba(' + tint + ',' + a + ')')
    g.fillStyle = gradient
    g.fillRect(0, 0, 128, 128)
  })
}
