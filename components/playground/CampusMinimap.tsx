'use client'

import { useEffect, useRef } from 'react'
import { stations,arcade, bounds, campusPaths, gameDoor, gazebo, plazaRadius, slots, trees } from '@/lib/playground/collision'
import { usePlaygroundStore, worldFrame } from '@/lib/playground/store'

export function CampusMinimap() {
  const map = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const ctx = map.current?.getContext('2d')
    if (!ctx) return
    const base = document.createElement('canvas'); base.width = base.height = 324
    const terrain = base.getContext('2d')
    if (!terrain) return
    terrain.setTransform(3, 0, 0, 3, 162, 162)
    terrain.fillStyle = '#789965'; terrain.fillRect(-54, -54, 108, 108)
    for (let i = -54; i < 54; i += 8) { terrain.fillStyle = '#9bb27c'; terrain.fillRect(i, -54, 4, 108) }
    terrain.fillStyle = '#dfd1a7'
    for (const { x, z, width, length } of campusPaths) terrain.fillRect(x - width / 2, z - length / 2, width, length)
    terrain.beginPath(); terrain.arc(0, 0, plazaRadius, 0, Math.PI * 2); terrain.fill()
    terrain.beginPath(); terrain.arc(0, 0, 2.8, 0, Math.PI * 2); terrain.fillStyle = '#47899a'; terrain.fill()
    terrain.beginPath(); terrain.arc(0, 0, 1.34, 0, Math.PI * 2); terrain.fillStyle = '#9ed9da'; terrain.fill()
    for (const [x, z] of trees) { terrain.beginPath(); terrain.arc(x, z, 1.58, 0, Math.PI * 2); terrain.fillStyle = '#4d754d'; terrain.fill() }
    terrain.beginPath(); terrain.ellipse(-14,-30,7,5,0,0,Math.PI*2); terrain.fillStyle='#36899e'; terrain.fill()
    terrain.fillStyle='#ae815b'; terrain.fillRect(-23,-30,18,2); terrain.fillRect(21,8,10,8)
    terrain.fillStyle='#faf1ca'; terrain.fillRect(-4,47,8,2)
    terrain.fillStyle = '#826248'; terrain.fillRect(gazebo[0] - 2.5, gazebo[1] - 2.5, 5, 5)
    terrain.fillStyle = '#c19266'; terrain.fillRect(gazebo[0] - 1.7, gazebo[1] - 1.7, 3.4, 3.4)
    terrain.save(); terrain.translate(arcade[0],arcade[1]); terrain.rotate(-arcade[2])
    terrain.fillStyle = '#513d85'; terrain.fillRect(-7.5,-5.5,15,11)
    terrain.fillStyle = '#a597fa'; terrain.fillRect(-6,-4,12,8); terrain.restore()
    terrain.fillStyle = '#fff0c8'; terrain.fillRect(gameDoor[0] - 1.2, gameDoor[2] - .72, 2.4, 1.44)
    terrain.strokeStyle = '#4f7151'; terrain.lineWidth = .58; terrain.strokeRect(-bounds, -bounds, 2*bounds, 2*bounds)
    function draw(context: CanvasRenderingContext2D) {
      context.setTransform(1, 0, 0, 1, 0, 0)
      context.drawImage(base, 0, 0)
      context.setTransform(3, 0, 0, 3, 162, 162)
      const { world, marker,zone } = usePlaygroundStore.getState()
      if(zone==='game_zone'){
        context.setTransform(8,0,0,8,162,162);context.fillStyle='#171930';context.fillRect(-21,-21,42,42);context.lineWidth=.3;context.strokeStyle='#65fcf5';context.strokeRect(-18,-14,36,28)
        context.fillStyle='#ff85c0';for(const [,x,z] of stations)context.fillRect(x-1.6,z-.85,3.2,1.7)
        context.fillStyle='#fcd087';context.fillRect(4,4.5,4,1);context.fillStyle='#73ffac';context.fillRect(-2,12,4,2)
      }else for (const group of world.groups) {
        const slot = slots[group.slot]
        if (!slot) continue
        context.fillStyle = '#a86943'; context.fillRect(slot[0] - 1.25, slot[2] - 1.25, 2.5, 2.5)
        context.strokeStyle = '#fff0c8'; context.lineWidth = .35; context.strokeRect(slot[0] - 1.25, slot[2] - 1.25, 2.5, 2.5)
      }
      for (const peer of worldFrame.remotes.values()) {
        if((peer.zone??'courtyard')!==zone)continue
        context.beginPath(); context.arc(peer.position[0], peer.position[2], marker === peer.userId ? 1.53 : .94, 0, Math.PI * 2)
        context.strokeStyle = '#223735'; context.lineWidth = .5
        context.fillStyle = marker === peer.userId ? '#f8d689' : '#f0e4ff'; context.fill(); context.stroke()
      }
      const local = worldFrame.local
      if (!local) return
      context.translate(local.position[0], local.position[2]); context.rotate(-local.rotationY); context.scale(1.9,1.9)
      context.beginPath(); context.moveTo(0, 1.95); context.lineTo(1.35, -1.35); context.lineTo(0, -.65); context.lineTo(-1.35, -1.35); context.closePath()
      context.strokeStyle = '#243432'; context.lineWidth = .56; context.fillStyle = '#c9ffdf'; context.fill(); context.stroke()
    }
    const paint = () => draw(ctx)
    worldFrame.drawMinimap = paint
    paint()
    return () => {
      if (worldFrame.drawMinimap === paint) worldFrame.drawMinimap = undefined
    }
  }, [])
  const inside=usePlaygroundStore(s=>s.zone==='game_zone')
  return <div className="pg-minimap">
    <canvas ref={map} width={324} height={324} role="img" aria-label={inside?'Game Zone floorplan with cabinets, lounge, classmates and south exit':'Courtyard map with your direction, classmates, group tables, fountain, gazebo and Game Zone'} />
  </div>
}
