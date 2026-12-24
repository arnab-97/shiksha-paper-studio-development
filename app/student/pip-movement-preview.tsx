'use client'

import { useEffect, useRef, useState } from 'react'
import { buddies, buddyIds, isBuddyId, type BuddyId } from './pip-buddies'
import { MascotArt } from './pip-mascot-art'
import { buddySleepSchedule, motionPreviews, travelPose, type BuddyState } from './pip-motion'
import { travelDuration, type BuddyJourney } from './pip-perches'

export function BuddyMovementPreview({ buddy, reducedMotion, christmas, onBack }: { buddy: BuddyId; reducedMotion: boolean; christmas: boolean; onBack: () => void }) {
  const [animal, setAnimal] = useState(buddy)
  const [state, setState] = useState<BuddyState>('idle')
  const [revision, setRevision] = useState(0)
  const stage = useRef<HTMLDivElement>(null)
  const previewTravel = state === 'idle' && revision > 0 && !reducedMotion
  const [journey, setJourney] = useState<BuddyJourney | null>(null)
  const label = motionPreviews.find(option => option[1] === state)?.[0] ?? 'Active'
  useEffect(() => {
    const actor = stage.current?.querySelector('.pip-art')
    if (!actor || !previewTravel) { setJourney(null); return }
    const duration = travelDuration[animal]
    const animation = actor.animate(Array.from({ length: 61 }, (_, i) => {
      const { distance, lift } = travelPose(animal, i / 60)
      return { translate: `${(distance - .5) * 78}px ${-lift * .52}px` }
    }), { duration, fill: 'forwards' })
    setJourney({ direction: 1, duration, progress: () => Number(animation.currentTime ?? 0) / duration })
    animation.onfinish = () => setJourney(null)
    return () => animation.cancel()
  }, [animal, previewTravel, revision])
  return <div className="pip-qa">
    <p className="pip-customize-hint">Try any character and replay its movement states. Previews do not change your saved buddy.</p>
    <label>Preview animal<select value={animal} onChange={event => {
      if (!isBuddyId(event.target.value)) return
      setAnimal(event.target.value)
      setRevision(value => value + 1)
    }}>
      {buddyIds.map(id => <option key={id} value={id}>{buddies[id].animal}</option>)}
    </select></label>
    <div className="pip-qa-stage" ref={stage} data-animal={animal} data-state={state}>
      <MascotArt id={animal} state={state} revision={revision} reducedMotion={reducedMotion} active peeking={false} journey={state === 'idle' ? journey : null} christmas={christmas} />
    </div>
    <p className="pip-customize-hint" role="status">{buddies[animal].animal} · {label}{state === 'night_sleep' ? ` (${buddySleepSchedule.label} IST)` : ''}{reducedMotion ? ' · Calm motion' : ''}</p>
    <div className="pip-qa-actions" role="group" aria-label="Movement states">
      {motionPreviews.map(([text, value]) => <button key={value} className="pip-reset" type="button" aria-pressed={value === state} onClick={() => { setState(value); setRevision(current => current + 1) }}>{text}</button>)}
    </div>
    <button className="pip-reset" type="button" onClick={onBack}>Back to Buddy settings</button>
  </div>
}
