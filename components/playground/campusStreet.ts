import { CampusKit, cream, gold, steel, wood } from './campusKit'

export function street(k: CampusKit) {
  k.at(8.5, 14, -0.52, () => {
    k.ao(0, 0, 5, 1.8)
    for (const x of [-1.53, 1.53]) k.post(x, 1.5, 0, 0.18, 3, wood, 'oak')
    k.box(0, 1.86, 0, 3.65, 2.17, 0.2, '#dfad7d')
    k.box(0, 2.99, 0, 4, 0.19, 0.72, 'white', 'tile')
    k.sign(0, 2.62, 0.12, 3.28, 0.42, ['Campus Notice Board'])
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * 1.08
      k.sign(
        x,
        1.71,
        0.12,
        0.96,
        1.17,
        [
          ['QUIZ', 'Finals', '4 PM'],
          ['ART', 'Open', 'Studio'],
          ['SCORES', 'Blue  8', 'Gold  6'],
        ][i],
        ['#ffce7c', '#94d6d2', '#fff1db'][i],
        '#3e3530'
      )
      k.add('crown', [x, 2.21, 0.16], [0.088, 0.088, 0.09], '#bf3832')
    }
  })
  k.post(-5.4, 1.56, 14, 0.19, 3.12, wood, 'oak')
  k.at(-5.4,14,.38,()=>{
    ;['← Study Meadow','↖ Gazebo','↗ Game Zone'].forEach((line,i)=>{
      const y=3.1-i*.71
      k.box(0,y,0,3.6,.65,.21,wood)
      for(const s of [-1,1])k.sign(0,y,s*.115,3.5,.59,[line],i===2?'#244b54':'#603121',cream,s===1?0:Math.PI)
    })
  })
  for (const x of [-6, 6]) {
    k.ao(x, 39, 2.3, 2)
    if (x < 0) {
      k.post(x, 0.57, 39, 0.91, 1.12)
      for (let i = 0; i < 16; i++)
        k.box(
          x + 0.46 * Math.sin(i * 0.393),
          0.57,
          39 + 0.46 * Math.cos(i * 0.393),
          0.14,
          0.9,
          0.095,
          '#ffb277',
          'oak',
          i * 0.393
        )
      k.post(x, 1.15, 39, 1, 0.14, '#3d8268')
      k.sign(x, 0.69, 39.54, 0.64, 0.42, ['RECYCLE'])
    } else {
      k.post(x, 0.53, 39, 0.39, 1.06, '#c3cecf')
      k.post(x, 1.07, 39, 0.91, 0.18, '#e5eded')
      k.post(x, 1.17, 39, 0.63, 0.05, '#548495')
      k.add('arch', [x, 1.21, 38.89], [0.4, 0.42, 0.57], '#efefee', 'iron')
    }
  }
  k.at(13, 40, Math.PI, () => {
    for (const x of [-4, 4]) for (const z of [-1.33, 1.33]) k.post(x, 1.47, z, 0.14, 2.94)
    k.add('box', [0, 2.94, 0], [8.83, 0.18, 3.76], '#3c837a', 'plain', [0.13, 0, 0])
    k.box(0, 0.08, 0, 8.55, 0.15, 3.46, cream, 'stone')
    k.box(0, 0.58, -1, 8, 0.14, 0.12, steel, 'iron')
    for (let i = 0; i < 4; i++)
      k.at(-3.15 + i * 1.62, 0, 0.97, () => {
        const c = ['#eb5a41', '#f3ab37', '#57b8db', '#9f81c5'][i]
        k.ao(0, 0, 3, 0.95, 0.17)
        for (const x of [-0.73, 0.73]) {
          k.add('hoop', [x, 0.6, 0], [0.86, 0.86, 0.86], '#282829', 'plain')
          for (let j = 0; j < 6; j++)
            k.line([x, 0.6, 0], [x + 0.42 * Math.sin(j * 1.047), 0.6 + 0.42 * Math.cos(j * 1.047), 0], 0.014, '#dddcca')
          k.line([x, 0.6, 0], [x - 0.19, 1.31, 0], 0.068, c, 'plain')
        }
        k.line([-0.73, 0.6, 0], [-0.05, 0.56, 0], 0.074, c, 'plain')
        k.line([-0.05, 0.56, 0], [0.57, 1.13, 0], 0.074, c, 'plain')
        k.line([-0.05, 0.56, 0], [-0.32, 1.38, 0], 0.074, c, 'plain')
        k.line([-0.26, 1.16, 0], [0.57, 1.13, 0], 0.074, c, 'plain')
        k.box(-0.32, 1.39, 0, 0.34, 0.1, 0.23, steel, 'plain')
        k.box(0.55, 1.31, 0, 0.08, 0.07, 0.72, steel, 'iron')
      })
    k.box(3.11, 0.33, 0, 0.29, 0.12, 1.46, '#fcca5a', 'plain')
    for (const z of [-0.76, 0.76]) k.add('hoop', [3.11, 0.29, z], [0.27, 0.27, 0.6], steel, 'iron', [0, Math.PI / 2, 0])
    k.post(3.11, 0.94, -0.66, 0.08, 1.33)
    k.box(3.11, 1.61, -0.66, 0.78, 0.085, 0.07, steel, 'iron')
  })
}
