"use client"

import { useState } from 'react'
import useSWR from 'swr'
import { Flag, ShieldCheck } from 'lucide-react'
import { reportReasons, type StorySnapshot } from '@/lib/storybook-schema'
import { StoryDialog, studioRequest } from './student/storybooks/story-controls'
import { StoryText } from './student/storybooks/story-reader'
import './student/storybooks/storybook.css'

const endpoint = '/api/educator/storybooks'
type Report = { book_id: string; publication_id: string; reason: keyof typeof reportReasons; created_at: string; title: string | null; hidden: boolean; current: boolean }
const path = (report: Report) => `${endpoint}?book=${report.book_id}&publication=${report.publication_id}`

export function StorybookModeration() {
  const feed = useSWR<{ reports: Report[] }>(endpoint, studioRequest)
  const [open, setOpen] = useState<Report | null>(null)
  const selected = useSWR<{ snapshot: StorySnapshot; hidden: boolean }>(open ? path(open) : null, studioRequest)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  async function hide(report: Report) {
    setBusy(true); setError('')
    try { await studioRequest(endpoint, { book: report.book_id, publication: report.publication_id }); await Promise.all([feed.mutate(), selected.mutate()]); setNotice('The book is hidden from your roster’s library.') }
    catch (error) { setError((error as Error).message) } finally { setBusy(false) }
  }
  return <section className="module-card storybook story-panel story-work" aria-labelledby="storybook-moderation">
    <div className="section-heading"><div><h2 id="storybook-moderation">Storybook moderation</h2><p>Review reports from the School Library for your roster. Private drafts are not accessible here.</p></div><ShieldCheck size={22} aria-hidden="true" /></div>
    {notice && <p className="story-status" role="status">{notice}</p>}
    {feed.isLoading ? <p role="status">Loading reports…</p> : feed.error ? <p className="form-error" role="alert">{feed.error.message}</p> : feed.data?.reports.length ? <ul className="story-fields">{feed.data.reports.map((report, index) => <li key={`${report.book_id}:${report.publication_id}:${index}`} className="story-suggestion"><strong>{report.title || 'Publication no longer available'}</strong><span><Flag size={14} aria-hidden="true" /> {reportReasons[report.reason]} · <time dateTime={report.created_at}>{new Date(report.created_at).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })}</time></span>{report.current && <div className="story-actions"><button className="secondary-button" onClick={() => { setError(''); setNotice(''); setOpen(report) }}>Review story</button>{report.hidden && <span>Hidden</span>}</div>}</li>)}</ul> : <p>No stories have been reported.</p>}
    {open && <StoryDialog title="Review reported story" onClose={() => { if (!busy) setOpen(null) }} wide>
      {selected.isLoading ? <p role="status">Loading publication…</p> : selected.error ? <p role="alert">{selected.error.message}</p> : selected.data && <>
        <p className="story-muted">By {selected.data.snapshot.byline} · {reportReasons[open.reason]}</p>
        <h3 className="font-serif">{selected.data.snapshot.title}</h3>
        {selected.data.snapshot.cover && <img className="story-page-art" src={`${path(open)}&asset=${selected.data.snapshot.cover.id}`} alt={selected.data.snapshot.cover.alt} loading="lazy" />}
        {selected.data.snapshot.pages.map((page, index) => <article className="story-paper" key={page.id} aria-label={`Page ${index + 1}`}>
          {page.art && <img className="story-page-art" src={`${path(open)}&asset=${page.art.id}`} alt={page.art.alt} loading="lazy" />}
          <StoryText doc={page.doc} /><footer className="story-page-number">{index + 1}</footer>
        </article>)}
        <p>{selected.data.hidden ? 'Hidden from the School Library.' : 'Hiding this book removes it and its illustrations from student view. It does not delete the student’s draft.'}</p>
        {!selected.data.hidden && <button className="primary-button" disabled={busy} onClick={() => hide(open)}>Hide from School Library</button>}
      </>}{error && <p role="alert" className="form-error">{error}</p>}
    </StoryDialog>}
  </section>
}
