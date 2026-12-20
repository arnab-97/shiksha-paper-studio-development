'use client'

import dynamic from 'next/dynamic'
import { Component, memo, useCallback, useState, type ReactNode } from 'react'
import { buddies, type BuddyId } from './pip-buddies'

const MascotScene = dynamic(() => import('./pip-mascot-scene'), { ssr: false })

class SceneBoundary extends Component<{ children: ReactNode; onLost: () => void }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch() { this.props.onLost() }
  render() { return this.state.failed ? null : this.props.children }
}

function BuddyIllustration({ id }: { id: BuddyId }) {
  const { coat, soft, accent } = buddies[id]
  return <svg className="pip-portrait" viewBox="0 0 160 144" fill="none" aria-hidden="true">
    {id === 'fox' && <g transform="rotate(38 120 94)"><ellipse cx="120" cy="94" rx="13" ry="26" fill={coat} /><ellipse cx="120" cy="76" rx="10" ry="10" fill={soft} /></g>}
    {id === 'otter' && <ellipse cx="122" cy="99" rx="26" ry="8" fill={coat} transform="rotate(-14 122 99)" />}
    <ellipse cx="80" cy="98" rx="39" ry="19" fill={coat} />
    <ellipse cx="80" cy="105" rx="25" ry="12" fill={soft} />
    {id === 'fox' && <><path d="M41 47 43 13Q47 10 69 35M119 47 117 13Q113 10 91 35" fill={coat} /><path d="m48 39 1-17 15 14m48 3-1-17-15 14" fill={soft} /></>}
    {id === 'rabbit' && <g>{[59, 101].map((x, i) => <g key={x} transform={`rotate(${i ? 12 : -12} ${x} 37)`}><ellipse cx={x} cy="37" rx="10" ry="28" fill={coat} /><ellipse cx={x} cy="31" rx="5" ry="20" fill={soft} /></g>)}</g>}
    {id === 'owl' && <path d="M43 47Q39 28 44 22q13 3 22 15m51 10q4-19-1-25-13 3-22 15" fill={coat} />}
    {id === 'otter' && <>{[43, 117].map(x => <g key={x}><circle cx={x} cy="44" r="12" fill={coat} /><circle cx={x} cy="44" r="6" fill={accent} /></g>)}</>}
    <ellipse cx="80" cy="64" rx={id === 'otter' ? 46 : 42} ry="29" fill={coat} />
    {id === 'fox' && <path d="M41 66q23-8 39 9 16-17 39-9-6 24-39 27Q47 90 41 66Z" fill={soft} />}
    {id === 'otter' && <ellipse cx="80" cy="77" rx="25" ry="12" fill={soft} />}
    {[64, 96].map(x => <g key={x}>
      {id === 'owl' && <><ellipse cx={x} cy="61" rx="17" ry="19" fill={soft} /><ellipse cx={x} cy="61" rx="11" ry="13" fill={accent} /></>}
      <ellipse cx={x} cy="61" rx={id === 'owl' ? 6 : 5} ry="7" fill="#30232f" />
      <circle cx={x - 1} cy="58" r="1.5" fill="#fff7e8" />
    </g>)}
    {id === 'owl' ? <path d="M74 71q6-5 12 0l-6 10Z" fill={accent} /> : <><ellipse cx="80" cy="74" rx="5" ry="3.5" fill={id === 'rabbit' ? accent : '#30232f'} /><path d="M77 81q3 3 6 0" stroke="#30232f" strokeWidth="1.5" strokeLinecap="round" /></>}
    {id === 'otter' && <path d="m46 73 16 3m-16 3 15 1m53-7-16 3m16 3-15 1" stroke="#30232f" strokeWidth="1.4" strokeLinecap="round" />}
    {[20, 140].map(x => <g key={x}><ellipse cx={x < 80 ? 34 : 126} cy="105" rx="21" ry="8" fill={coat} /><ellipse cx={x} cy="115" rx="11" ry="7.5" fill={id === 'owl' ? coat : soft} /></g>)}
  </svg>
}

export const MascotArt = memo(function MascotArt({ id, reducedMotion }: { id: BuddyId; reducedMotion: boolean }) {
  const [scene, setScene] = useState<'loading' | 'ready' | 'lost'>('loading')
  const ready = useCallback(() => setScene(value => value === 'lost' ? value : 'ready'), [])
  const lost = useCallback(() => setScene('lost'), [])

  return <div className="pip-art" aria-hidden="true" data-scene={scene}>
    {scene !== 'ready' && <BuddyIllustration id={id} />}
    {scene !== 'lost' && <div className="pip-canvas">
      <SceneBoundary onLost={lost}>
        <MascotScene id={id} reducedMotion={reducedMotion} onReady={ready} onLost={lost} />
      </SceneBoundary>
    </div>}
  </div>
})
