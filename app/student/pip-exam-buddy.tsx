'use client'

import { useEffect, useState } from 'react'
import { buddyTabKey, type BuddyId } from './pip-buddies'
import { MascotArt } from './pip-mascot-art'

export function ExamBuddy({ id, studentId, christmas }: { id: BuddyId; studentId: string; christmas: boolean }) {
  const [calm, setCalm] = useState(true)
  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => {
      try {
        setCalm(media.matches || JSON.parse(sessionStorage.getItem(buddyTabKey(studentId)) ?? 'null')?.calm === true)
      } catch { setCalm(media.matches) }
    }
    sync()
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [studentId])
  return <span className="pip-exam-buddy" data-state="exam_focus" aria-hidden="true">
    <MascotArt id={id} christmas={christmas} reducedMotion={calm} active peeking={false} journey={null} state="exam_focus" revision={0} />
  </span>
}
