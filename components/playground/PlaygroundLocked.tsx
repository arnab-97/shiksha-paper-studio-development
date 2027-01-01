'use client'

import Link from 'next/link'
import { ArrowRight, CalendarClock, Check, CircleAlert, LockKeyhole, Zap } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Gate } from '@/lib/playground/types'

function Countdown({ endsAt }: { endsAt: string }) {
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => { const tick = () => setNow(Date.now()); tick(); const timer = window.setInterval(tick, 1000); return () => window.clearInterval(timer) }, [])
  if (now === null) return null
  const seconds = Math.max(0, Math.ceil((Date.parse(endsAt) - now) / 1000))
  return <time dateTime={endsAt}>{seconds ? `${Math.floor(seconds / 3600)}h ${Math.floor(seconds / 60) % 60}m ${seconds % 60}s left` : 'Exam window ended — refresh to check'}</time>
}

export function PlaygroundLocked({ gate, demo, retry }: { gate: Gate | null; demo: boolean; retry: () => void }) {
  return <section className="pg-lock" aria-labelledby="pg-lock-title">
    <div className="pg-lock-art" aria-hidden="true" />
    <div className="pg-lock-body">
      <span className="pg-lock-icon"><LockKeyhole size={24} /></span>
      <p className="pg-eyebrow">COURTYARD ACCESS</p>
      <h2 id="pg-lock-title">{gate ? 'Playground Locked' : 'Could not check courtyard access'}</h2>
      <p>{gate ? 'Finish your study commitments, then meet your friends in the courtyard.' : 'We couldn’t verify your access right now. Try again in a moment.'}</p>
      {gate && <div className="pg-gates">
        <div className="pg-gate"><span data-pass={!gate.exams.length}>{gate.exams.length ? <CircleAlert /> : <Check />}</span><div><strong>Live pending exams</strong><small>{gate.exams.length ? `${gate.exams.length} to complete` : 'No live pending exams'}</small></div><CalendarClock size={17} /></div>
        {gate.exams.map(exam => <div className="pg-exam" key={exam.id}><div><strong>{exam.title}</strong>{exam.endsAt && <Countdown endsAt={exam.endsAt} />}</div>{!demo && <Link href="/student/assessments#assessment-queue-heading" aria-label={`Open assessment queue for ${exam.title}`}>Open exams <ArrowRight size={14} /></Link>}</div>)}
        <div className="pg-gate"><span data-pass={gate.sprintComplete}>{gate.sprintComplete ? <Check /> : <CircleAlert />}</span><div><strong>Today&apos;s Daily Sprint</strong><small>{gate.sprintComplete ? 'Completed' : 'Not completed · India Standard Time'}</small></div><Zap size={17} /></div>
        {!gate.sprintComplete && !demo && <Link className="pg-button pg-primary" href="/student/sprint">Go to Daily Sprint <ArrowRight size={16} /></Link>}
      </div>}
      <p className="pg-lock-note">Closed or missed exams do not block Playground access.</p>
      {!demo && <button className="pg-button" type="button" onClick={retry}>Refresh access</button>}
    </div>
  </section>
}
