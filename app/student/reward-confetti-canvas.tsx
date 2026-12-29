'use client'

import { useEffect, useRef } from 'react'

export function RewardConfettiCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const bounds = canvas.getBoundingClientRect()
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5)
    canvas.width = Math.round(bounds.width * ratio)
    canvas.height = Math.round(bounds.height * ratio)
    context.setTransform(ratio, 0, 0, ratio, 0, 0)
    const palette = getComputedStyle(document.querySelector('.student-surface') ?? canvas)
    const colors = [palette.getPropertyValue('--sp-brand').trim() || '#70d1aa', palette.getPropertyValue('--sp-marker').trim() || '#e3c86a']
    const pieces = Array.from({ length: 18 }, (_, index) => ({
      angle: Math.PI * 2 * index / 18,
      speed: 12 + (index % 4) * 4,
      size: 3 + index % 3,
      color: colors[index % colors.length] ?? colors[0] ?? '#70d1aa',
    }))
    const started = performance.now()
    let frame = 0
    const draw = (now: number) => {
      const progress = Math.min(1, (now - started) / 760)
      context.clearRect(0, 0, bounds.width, bounds.height)
      for (const piece of pieces) {
        const travel = piece.speed * progress
        context.save()
        context.translate(bounds.width / 2 + Math.cos(piece.angle) * travel, bounds.height / 2 + Math.sin(piece.angle) * travel + progress * progress * 10)
        context.rotate(piece.angle + progress * 5)
        context.globalAlpha = 1 - progress
        context.fillStyle = piece.color
        context.fillRect(-piece.size / 2, -piece.size / 2, piece.size, piece.size * 1.5)
        context.restore()
      }
      if (progress < 1) frame = requestAnimationFrame(draw)
      else context.clearRect(0, 0, bounds.width, bounds.height)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [])

  return <canvas ref={canvasRef} />
}
