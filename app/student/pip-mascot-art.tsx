'use client'

import dynamic from 'next/dynamic'
import { Component, memo, useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { buddies, type BuddyId } from './pip-buddies'
import { actionLength, buddyPose, isRestingBuddy, type BuddyState } from './pip-motion'
import type { PoseProps } from './pip-mascot-scene'

const MascotScene = dynamic(() => import('./pip-mascot-scene'), { ssr: false })

class SceneBoundary extends Component<{ children: ReactNode; onLost: () => void }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch() { this.props.onLost() }
  render() { return this.state.failed ? null : this.props.children }
}

export function BuddyIllustration({ id, peeking = false, christmas = false, state = 'idle' }: { id: BuddyId; peeking?: boolean; christmas?: boolean; state?: BuddyState }) {
  const gradient = useId()
  const sleeping = state === 'night_sleep'
  const resting = isRestingBuddy(state)
  const { coat, soft, accent } = buddies[id]
  const fur = `url(#${gradient})`
  return <svg className="pip-portrait" viewBox="0 0 144 144" fill="none" aria-hidden="true">
    <defs><radialGradient id={gradient} cx="33%" cy="24%" r="75%"><stop stopColor={soft} stopOpacity=".88" /><stop offset=".66" stopColor={coat} /><stop offset="1" stopColor={coat} /></radialGradient></defs>
    {id === 'fox' && <g transform="rotate(29 109 110)"><ellipse cx="109" cy="111" rx="13" ry="25" fill={fur} /><ellipse cx="109" cy="93" rx="10" ry="10" fill={soft} /></g>}
    {id === 'puppy' && <ellipse cx="106" cy="109" rx="8" ry="17" fill={accent} transform="rotate(38 106 109)" />}
    <ellipse cx="77" cy="111" rx="29" ry="24" fill={fur} />
    <ellipse cx="77" cy="117" rx="21" ry="15" fill={soft} />
    <path d="M54 104q24 6 45 0l-2 7q-21 4-42-1Z" fill={christmas ? '#a82f3a' : '#4864ac'} />
    <path d="M85 108q15 1 12 13l-9-3Z" fill={christmas ? '#a82f3a' : '#4864ac'} />
    <circle cx="87" cy="109" r="2.5" fill="#fff5e5" />
    {id === 'fox' && <><path d="M38 56Q36 30 43 11q4-9 29 27m44 18q4-25-3-44-4-9-32 25" fill={fur} /><path d="M45 46q-2-14 2-25 7 3 17 17m45 9q3-15 0-25-8 3-18 16" fill={soft} /></>}
    {id === 'rabbit' && <g>{[58, 96].map((x, i) => <g key={x} transform={`rotate(${i ? 13 : -13} ${x} 41)`}><ellipse cx={x} cy="33" rx="10" ry="28" fill={fur} /><ellipse cx={x} cy="29" rx="5" ry="19" fill={soft} /></g>)}</g>}
    {id === 'owl' && <path d="M41 52q-4-18 2-24 10 2 24 12m46 12q5-18-1-24-11 2-24 12" fill={fur} />}
    {id === 'otter' && [43, 112].map(x => <g key={x}><circle cx={x} cy="49" r="10" fill={fur} /><circle cx={x} cy="49" r="5" fill={accent} /></g>)}
    {id === 'puppy' && <><ellipse cx="42" cy="63" rx="11" ry="24" fill={accent} transform="rotate(15 42 63)" /><ellipse cx="112" cy="63" rx="11" ry="24" fill={accent} transform="rotate(-15 112 63)" /></>}
    <ellipse cx="77" cy="71" rx={id === 'otter' ? 42 : 39} ry="29" fill={fur} />
    {christmas && <g transform={id === 'rabbit' ? 'translate(20 7) scale(.78)' : undefined}>
      <path d="M56 45Q60 19 79 18q11 0 17 14l-7 3q-6-9-9-5-2 5 6 15Z" fill="#a82f3a" />
      <path d="M57 45q14-7 27-1" stroke="#fff5e5" strokeWidth="6" strokeLinecap="round" /><circle cx="95" cy="34" r="5" fill="#fff5e5" />
    </g>}
    {id === 'fox' && <path d="M39 75q16-10 38 10 19-20 40-10-9 25-40 25Q47 99 39 75Z" fill={soft} />}
    {(id === 'otter' || id === 'puppy') && <ellipse cx="77" cy="84" rx="22" ry="13" fill={soft} />}
    {[62, 92].map(x => <g key={x}>
      {id === 'owl' && <><ellipse cx={x} cy="68" rx="16" ry="18" fill={soft} /><ellipse cx={x} cy="68" rx="10" ry="11" fill={accent} /></>}
      {id !== 'owl' && <><path d={`M${x - 4} 56q4-3 8 0`} stroke={accent} strokeWidth="2" strokeLinecap="round" /><ellipse cx={x < 77 ? 51 : 103} cy="80" rx="5" ry="2.5" fill="#e99387" /></>}
      {sleeping ? <path d={`M${x - 5} 68q5 4 10 0`} stroke="#2d2230" strokeWidth="2" strokeLinecap="round" /> : <>
        <ellipse cx={x} cy="67" rx={id === 'owl' ? 6.4 : 5.3} ry={resting ? 2.2 : 7.7} fill="#2d2230" />
        {!resting && <><circle cx={x - 1.4} cy="64.2" r="1.55" fill="#fff5e5" /><circle cx={x + 1.6} cy="69.6" r=".65" fill="#fff5e5" /></>}
      </>}
    </g>)}
    {id === 'owl' ? <path d="M71 76q6-5 12 0l-4 8q-2 3-4 0Z" fill={accent} /> : <><ellipse cx="77" cy="78" rx={id === 'otter' ? 7 : 5.4} ry="3.6" fill={id === 'rabbit' ? accent : '#2d2230'} /><ellipse cx="77" cy="89" rx="5" ry="3.2" fill="#2d2230" /><ellipse cx="78" cy="90.3" rx="2.4" ry=".9" fill="#e99387" /></>}
    {id === 'otter' && <path d="m46 82 17 3m-17 2 16 1m46-6-17 3m17 2-16 1" stroke="#2d2230" strokeWidth="1.35" strokeLinecap="round" />}
    <g transform={peeking ? 'translate(-13 7)' : undefined}>
      <ellipse cx="51" cy="97" rx="23" ry="6.5" fill={fur} transform="rotate(9 51 97)" />
      <ellipse cx="34" cy="94" rx="9.5" ry="6.9" fill={id === 'owl' ? coat : soft} transform="rotate(14 34 94)" />
      <path d="m31 93-1 3m5-2-1 3" stroke={accent} strokeWidth="1.1" strokeLinecap="round" />
    </g>
  </svg>
}

function fallbackTransform(p: ReturnType<typeof buddyPose>) {
  return `translate(${p.x * 21}px, ${-p.y * 21}px) rotate(${p.roll}rad) scale(${p.width},${p.height})`
}

export const MascotArt = memo(function MascotArt(pose: PoseProps) {
  const { id, peeking, christmas, active, reducedMotion, state, revision, journey } = pose
  const [scene, setScene] = useState<'loading' | 'ready' | 'lost'>('loading')
  const fallback = useRef<HTMLSpanElement>(null)
  const ready = useCallback(() => setScene(value => value === 'lost' ? value : 'ready'), [])
  const lost = useCallback(() => setScene('lost'), [])
  const resting = isRestingBuddy(state)

  useEffect(() => {
    if (!active || scene === 'ready' || !fallback.current || typeof fallback.current.animate !== 'function') return
    const once = state in actionLength
    if (reducedMotion && !once) return
    const duration = reducedMotion ? 180 : journey ? journey.duration : once ? actionLength[state as keyof typeof actionLength] : 4200
    const steps = reducedMotion ? 2 : 61
    const frames = Array.from({ length: steps }, (_, i) => {
      const at = i / (steps - 1)
      const time = reducedMotion ? state === 'petted' ? .36 : 0 : (once || journey ? at : (1 - Math.cos(at * Math.PI)) / 2) * duration / 1000
      const p = buddyPose(id, state, time, journey && !reducedMotion && at < 1 ? at : 1, journey?.direction ?? 1, reducedMotion, duration / 1000)
      return { opacity: reducedMotion && i === 0 ? .76 : 1, transform: fallbackTransform(p) }
    })
    const loop = !once && !journey && !reducedMotion
    const animation = fallback.current.animate(frames, { duration, iterations: loop ? Infinity : 1, direction: loop ? 'alternate' : 'normal', fill: 'both' })
    if (journey) animation.currentTime = journey.progress() * duration
    return () => animation.cancel()
  }, [active, scene, reducedMotion, id, state, revision, journey])

  return <span className="pip-art" aria-hidden="true" data-scene={scene} data-reduced={reducedMotion}>
    {scene !== 'ready' && <span className="pip-fallback" ref={fallback} style={resting ? { transform: fallbackTransform(buddyPose(id, state, 0, 1, 1, true)) } : undefined}><BuddyIllustration id={id} peeking={peeking && !resting} christmas={christmas} state={state} /></span>}
    {scene !== 'lost' && <span className="pip-canvas">
      <SceneBoundary onLost={lost}>
        <MascotScene {...pose} onReady={ready} onLost={lost} />
      </SceneBoundary>
    </span>}
  </span>
})
