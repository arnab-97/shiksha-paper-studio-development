'use client'

import { useEffect, useRef, useState } from 'react'

type Point = { x: number; y: number }

const spotlightSelector = '.field-next, .desk-studio-focus, .desk-today-card, .portal-stat, .result-report, .portal-resource, .classmate-row, .profile-card, .story-shelf-item, .typing-game-card, .sc-post, .sc-card'

export function AmbientField() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [enabled, setEnabled] = useState(false)

  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d', { alpha: true })
    if (!canvas || !context) return

    const spotlight = document.createElement('div')
    spotlight.className = 'student-spotlight-overlay'
    spotlight.setAttribute('aria-hidden', 'true')
    spotlight.dataset.visible = 'false'
    document.body.appendChild(spotlight)
    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory
    const lowMemory = typeof memory === 'number' && memory <= 4
    let frame = 0
    let lastFrame = 0
    let width = 0
    let height = 0
    let points: Point[] = []
    let pointer: Point | null = null
    let latestMousePosition: Point | null = null
    let spotlightFrame = 0
    let pendingSpotlight: Point | null = null
    let visible = !document.hidden
    let active = false

    const hideSpotlight = () => {
      latestMousePosition = null
      pendingSpotlight = null
      if (spotlightFrame) {
        cancelAnimationFrame(spotlightFrame)
        spotlightFrame = 0
      }
      spotlight.dataset.visible = 'false'
    }

    const resize = () => {
      const bounds = canvas.getBoundingClientRect()
      width = bounds.width
      height = bounds.height
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5)
      canvas.width = Math.round(width * ratio)
      canvas.height = Math.round(height * ratio)
      context.setTransform(ratio, 0, 0, ratio, 0, 0)
      points = []
      const columns = Math.ceil(width / 64)
      const rows = Math.ceil(height / 64)
      for (let row = 0; row <= rows; row += 1) {
        for (let column = 0; column <= columns; column += 1) {
          points.push({ x: column * 64 + (row % 2 ? 14 : 0), y: row * 64 })
        }
      }
    }

    const draw = (time: number) => {
      frame = 0
      if (!active || !visible || time - lastFrame < 33) {
        if (active && visible) frame = requestAnimationFrame(draw)
        return
      }
      lastFrame = time
      context.clearRect(0, 0, width, height)
      context.lineWidth = 0.7
      for (let index = 0; index < points.length; index += 1) {
        const point = points[index]
        if (!point) continue
        let influence = 0
        if (pointer) {
          const distance = Math.hypot(point.x - pointer.x, point.y - pointer.y)
          influence = Math.max(0, 1 - distance / 150)
        }
        context.fillStyle = `rgba(112, 209, 170, ${0.12 + influence * 0.34})`
        context.beginPath()
        context.arc(point.x, point.y, 1 + influence * 1.3, 0, Math.PI * 2)
        context.fill()
        if (!influence) continue
        context.strokeStyle = `rgba(112, 209, 170, ${influence * 0.09})`
        for (let neighbor = index + 1; neighbor < Math.min(index + 5, points.length); neighbor += 1) {
          const next = points[neighbor]
          if (next && Math.hypot(point.x - next.x, point.y - next.y) < 105) {
            context.beginPath()
            context.moveTo(point.x, point.y)
            context.lineTo(next.x, next.y)
            context.stroke()
          }
        }
      }
      if (active && visible) frame = requestAnimationFrame(draw)
    }

    const start = () => {
      active = !motionPreference.matches && !lowMemory
      setEnabled(active)
      if (!active) {
        pointer = null
        hideSpotlight()
      }
      if (!active || !visible || frame) return
      resize()
      frame = requestAnimationFrame(draw)
    }
    const onVisibility = () => {
      visible = !document.hidden
      if (!visible) {
        pointer = null
        hideSpotlight()
        if (frame) {
          cancelAnimationFrame(frame)
          frame = 0
        }
      } else start()
    }
    const updateSpotlight = (x: number, y: number) => {
      const node = document.elementFromPoint(x, y)
      const target = node instanceof Element ? node.closest<HTMLElement>(spotlightSelector) : null
      if (!target) { spotlight.dataset.visible = 'false'; return }
      const bounds = target.getBoundingClientRect()
      const targetStyle = getComputedStyle(target)
      spotlight.style.setProperty('--spot-left', `${bounds.left}px`)
      spotlight.style.setProperty('--spot-top', `${bounds.top}px`)
      spotlight.style.setProperty('--spot-width', `${bounds.width}px`)
      spotlight.style.setProperty('--spot-height', `${bounds.height}px`)
      spotlight.style.setProperty('--spot-radius', targetStyle.borderRadius)
      spotlight.style.setProperty('--spot-color', targetStyle.getPropertyValue('--sp-brand').trim() || '#70d1aa')
      spotlight.style.setProperty('--spot-x', `${x - bounds.left}px`)
      spotlight.style.setProperty('--spot-y', `${y - bounds.top}px`)
      spotlight.dataset.visible = 'true'
    }
    const scheduleSpotlight = (x: number, y: number) => {
      pendingSpotlight = { x, y }
      if (spotlightFrame) return
      spotlightFrame = requestAnimationFrame(() => {
        spotlightFrame = 0
        const position = pendingSpotlight
        pendingSpotlight = null
        if (position && active && !motionPreference.matches) updateSpotlight(position.x, position.y)
      })
    }
    const onPointerMove = (event: PointerEvent) => {
      if (!active || motionPreference.matches) { pointer = null; hideSpotlight(); return }
      pointer = { x: event.clientX, y: event.clientY }
      if (event.pointerType !== 'mouse') { hideSpotlight(); return }
      latestMousePosition = { x: event.clientX, y: event.clientY }
      scheduleSpotlight(event.clientX, event.clientY)
    }
    const onScroll = () => {
      if (active && latestMousePosition) scheduleSpotlight(latestMousePosition.x, latestMousePosition.y)
    }
    const onPointerLeave = (event: PointerEvent) => {
      if (event.relatedTarget !== null) return
      pointer = null
      hideSpotlight()
    }

    start()
    window.addEventListener('resize', resize, { passive: true })
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    window.addEventListener('pointerout', onPointerLeave, { passive: true })
    document.addEventListener('scroll', onScroll, { capture: true, passive: true })
    document.addEventListener('visibilitychange', onVisibility)
    motionPreference.addEventListener('change', start)
    return () => {
      active = false
      if (frame) cancelAnimationFrame(frame)
      if (spotlightFrame) cancelAnimationFrame(spotlightFrame)
      spotlight.remove()
      window.removeEventListener('resize', resize)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerout', onPointerLeave)
      document.removeEventListener('scroll', onScroll, true)
      document.removeEventListener('visibilitychange', onVisibility)
      motionPreference.removeEventListener('change', start)
    }
  }, [])

  return <div className="student-ambient-field" data-enabled={enabled} aria-hidden="true"><canvas ref={canvasRef} /></div>
}
