import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ArrowLeft, Gamepad2 } from 'lucide-react'
import { StudentPortalHeader } from '../student-portal-header'
import { checkPlaygroundAccess, demoPermitted, playgroundConfigured, playgroundProfile, playgroundStudent } from '@/lib/playground/access'
import { PlaygroundClient } from '@/components/playground/PlaygroundClient'
import type { Gate } from '@/lib/playground/types'

export const metadata = { title: '3D Playground | shiksha.studio', description: 'Explore the Study Desk courtyard, find classmates, and play quick games after your Daily Sprint.', robots: { index: false, follow: false } }

export default async function StudentPlaygroundPage({ searchParams }: { searchParams: Promise<{ demo?: string }> }) {
  const { demo: requestedDemo } = await searchParams
  const preview = demoPermitted()
  const actor = playgroundConfigured() && !(preview && requestedDemo === '1') ? await playgroundStudent() : null
  const demo = preview && (!actor || requestedDemo === '1')
  if (!actor && !demo) redirect('/student/login')
  const gate: Gate | null = actor && !demo ? await checkPlaygroundAccess(actor.id).catch(error => { console.error('[playground/access]', error); return null }) : null
  const profile = actor && gate?.allowed ? await playgroundProfile(actor) : null
  return <div className={actor && !demo ? 'portal-page field-desk' : 'portal-page'}>
    {actor && !demo && <StudentPortalHeader studentName={actor.name} current="playground" courtyardAllowed={Boolean(gate?.allowed)} />}
    <main id="student-main" className="pg-page" tabIndex={-1}>
      <div className="pg-heading"><div className="pg-title"><span className="pg-title-icon"><Gamepad2 size={25} aria-hidden="true" /></span><div><p className="pg-eyebrow">STUDY DESK / PLAY</p><h1>3D Playground<span>.</span></h1></div></div><Link className="pg-back" href="/student/assessments"><ArrowLeft size={16} /> Study Desk</Link></div>
      <p className="pg-intro">A little room to roam. Meet classmates, pull up a chair, or head to the Game Zone.</p>
      <PlaygroundClient profile={profile} initialGate={gate} demo={demo} />
    </main>
  </div>
}
