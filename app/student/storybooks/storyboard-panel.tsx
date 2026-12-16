"use client"

import { useState } from 'react'
import { ArrowDown, ArrowUp, ImagePlus, Sparkles } from 'lucide-react'
import { briefSchema, pageCounts, type StoryBrief } from '@/lib/storybook-schema'

const defaults = { idea: '', language: '', tone: '', style: '', count: 8 }
const fields = [['premise', 'Premise'], ['setting', 'Setting'], ['beginning', 'Beginning'], ['middle', 'Middle'], ['ending', 'Ending'], ['style', 'Illustration style'], ['cover', 'Cover direction'], ['language', 'Story language']] as const
export function StoryboardPanel({ initial, credits, drafting, locked, onGenerate, onSave, onApprove, onPreview }: { initial: StoryBrief | null; credits: number | undefined; drafting: boolean; locked: boolean; onGenerate: (input: typeof defaults, revise: string) => Promise<StoryBrief>; onSave: (brief: StoryBrief) => Promise<void>; onApprove: (brief: StoryBrief) => Promise<void>; onPreview: () => void }) {
  const [open, setOpen] = useState(!drafting)
  const [idea, setIdea] = useState({ ...defaults, count: initial?.scenes.length ?? 8, language: initial?.language ?? '', tone: initial?.tone ?? '' })
  const [brief, setBrief] = useState(initial)
  const [revision, setRevision] = useState('')
  const [working, setWorking] = useState('')
  const [error, setError] = useState('')
  async function act(label: string, action: () => Promise<void>) {
    setWorking(label); setError('')
    try { await action() } catch (err) { setError((err as Error).message) } finally { setWorking('') }
  }
  const valid = briefSchema.safeParse(brief).success
  return <details className="story-panel story-guide" open={open} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary className="font-serif">{drafting && brief ? `Storyboard · ${brief.scenes.length} planned pages` : brief ? 'Review your storyboard' : 'Start with an idea'}</summary>
    <p className="story-muted">Plan the story first. Writing begins only when you approve and ask for a draft. You can also add a blank page and write on your own.</p>
    {!brief ? <div className="story-fields">
      <label className="story-field">What is your story about?<textarea maxLength={1500} placeholder="A tiny dragon who has never seen the moon…" value={idea.idea} onChange={event => setIdea({ ...idea, idea: event.target.value })} /></label>
      <label className="story-field">Number of pages<select value={idea.count} onChange={event => setIdea({ ...idea, count: Number(event.target.value) })}>{pageCounts.map(value => <option key={value}>{value}</option>)}</select></label>
      <details className="story-options"><summary>Optional settings</summary><div className="story-field-grid">
        <label className="story-field">Language<input maxLength={55} value={idea.language} onChange={event => setIdea({ ...idea, language: event.target.value })} /></label>
        <label className="story-field">Tone<input maxLength={70} value={idea.tone} onChange={event => setIdea({ ...idea, tone: event.target.value })} /></label>
        <label className="story-field">Art style<input maxLength={100} value={idea.style} onChange={event => setIdea({ ...idea, style: event.target.value })} /></label>
      </div></details>
      <button className="portal-button story-primary" disabled={!(credits && credits > 0) || !!working || idea.idea.trim().length < 5} onClick={() => act('Making a storyboard…', async () => { const result = await onGenerate(idea, ''); setBrief(result); await onSave(result) })}><Sparkles size={17} aria-hidden="true" /> Make my storyboard · 1 text credit</button>
    </div> : <fieldset className="story-fields min-w-0" disabled={locked} aria-label="Storyboard fields">
      <label className="story-field">Narrative tone <small>Optional</small><input maxLength={70} value={brief.tone ?? ''} onChange={event => setBrief({ ...brief, tone: event.target.value.trim() ? event.target.value : undefined })} /></label>
      <div className="story-field-grid">{fields.map(([key, label]) => <label key={key} className="story-field">{label}<textarea maxLength={key === 'language' ? 55 : 420} value={brief[key]} onChange={event => setBrief({ ...brief, [key]: event.target.value })} /></label>)}</div>
      <label className="story-field">Characters <small>One per line, with appearance details</small><textarea maxLength={2500} value={brief.characters.join('\n')} onChange={event => setBrief({ ...brief, characters: event.target.value.split('\n') })} /></label>
      <ol className="story-beats">{brief.scenes.map((scene, index) => <li key={index}><div className="story-beat-top"><strong>Page {index + 1}</strong><div className="story-actions">
        {[-1, 1].map(delta => { const Icon = delta < 0 ? ArrowUp : ArrowDown; return <button type="button" className="story-icon-button" key={delta} aria-label={`Move page ${index + 1} ${delta < 0 ? 'up' : 'down'}`} disabled={index + delta < 0 || index + delta >= brief.scenes.length} onClick={() => { const scenes = [...brief.scenes]; [scenes[index], scenes[index + delta]] = [scenes[index + delta], scenes[index]]; setBrief({ ...brief, scenes }) }}><Icon size={17} /></button> })}
      </div></div>{(['beat', 'art'] as const).map(key => <label key={key} className="story-field">{key === 'beat' ? 'What happens' : 'Art direction'}<textarea maxLength={420} value={scene[key]} onChange={event => setBrief({ ...brief, scenes: brief.scenes.map((item, i) => i === index ? { ...item, [key]: event.target.value } : item) })} /></label>)}</li>)}</ol>
      <div className="story-actions"><button className="portal-button portal-button-secondary" disabled={!valid || !!working} onClick={() => act('Saving the storyboard…', () => onSave(brief))}>Save storyboard</button><button className="portal-button portal-button-secondary" disabled={!valid || !!working} onClick={() => act('Saving art directions…', async () => { await onSave(brief); onPreview() })}><ImagePlus size={16} aria-hidden="true" /> Art preview options</button></div>
      <label className="story-field">Ask AI to revise the storyboard<textarea maxLength={400} value={revision} onChange={event => setRevision(event.target.value)} /></label>
      <div className="story-actions"><button className="portal-button portal-button-secondary" disabled={!(credits && credits > 0) || !revision.trim() || !valid || !!working} onClick={() => act('Revising the storyboard…', async () => { await onSave(brief); const result = await onGenerate({ ...idea, idea: idea.idea.trim() || brief.premise, count: brief.scenes.length }, revision); setBrief(result); await onSave(result); setRevision('') })}>Revise · 1 text credit</button>
      <button className="portal-button story-primary" disabled={drafting || !(credits && credits > 0) || !valid || !!working} onClick={() => act('Approving the storyboard…', async () => { await onApprove(brief); setOpen(false) })}>Approve &amp; write draft · 1 text credit</button></div>
    </fieldset>}
    {locked && <p className="story-muted">The approved storyboard is locked while draft pages are being written.</p>}
    {working && <p role="status">{working}</p>}{error && <p className="story-error" role="alert">{error}</p>}
  </details>
}
