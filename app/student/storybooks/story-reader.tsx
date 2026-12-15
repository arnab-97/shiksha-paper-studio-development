"use client"

import { Fragment, useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, Flag, Heart } from 'lucide-react'
import { plainText, reportReasons, type Art, type StoryDocument, type StorySnapshot } from '@/lib/storybook-schema'
import { api, artSrc, StoryDialog, studioRequest } from './story-controls'

export function Cover({ bookId, title, cover, publication, variant = 0, thumbnail = false }: { bookId: string; title: string; cover: Art | null; publication?: string | null; variant?: number; thumbnail?: boolean }) {
  return <div className="story-cover" data-variant={variant}>
    {cover ? <img src={artSrc(bookId, cover.id, publication, thumbnail)} alt={cover.alt} loading="lazy" decoding="async" /> : <><BookOpen size={30} aria-hidden="true" /><span className="font-serif">{title}</span></>}
  </div>
}

type ContentNode = { type: string; text?: string; marks?: { type: string }[]; attrs?: { level?: number; start?: number }; content?: ContentNode[] }
function renderNode(node: ContentNode, key: number): ReactNode {
  const children = node.content?.map(renderNode)
  switch (node.type) {
    case 'text': return <Fragment key={key}>{node.marks?.reduce<ReactNode>((text, mark) => mark.type === 'bold' ? <strong>{text}</strong> : mark.type === 'italic' ? <em>{text}</em> : mark.type === 'underline' ? <u>{text}</u> : text, node.text) ?? node.text}</Fragment>
    case 'hardBreak': return <br key={key} />
    case 'heading': return node.attrs?.level === 3 ? <h3 key={key}>{children}</h3> : <h2 key={key}>{children}</h2>
    case 'blockquote': return <blockquote key={key}>{children}</blockquote>
    case 'bulletList': return <ul key={key}>{children}</ul>
    case 'orderedList': return <ol key={key} start={node.attrs?.start}>{children}</ol>
    case 'listItem': return <li key={key}>{children}</li>
    case 'paragraph': return <p key={key}>{children}</p>
    default: return null
  }
}
export function StoryText({ doc, plain = false }: { doc: StoryDocument; plain?: boolean }) {
  return <div className="story-prose">{plain ? doc.content.map((block, index) => <p key={index}>{plainText(block)}</p>) : doc.content.map(renderNode)}</div>
}
export function StoryReader({ bookId, snapshot, publication }: { bookId: string; snapshot: StorySnapshot; publication?: string }) {
  const [index, setIndex] = useState(0)
  const [plain, setPlain] = useState(false)
  if (!snapshot.pages.length) return <p>Add a page to preview your book.</p>
  const active = Math.min(index, snapshot.pages.length - 1)
  return <div className="story-reading">
    <div className="story-reader-title"><Cover bookId={bookId} title={snapshot.title} cover={snapshot.cover} publication={publication} thumbnail /><div><p className="story-kicker">STORYBOOK</p><h2 className="font-serif">{snapshot.title}</h2><p>By {snapshot.byline}</p></div></div>
    <div className="story-reader-tools"><button className="portal-button portal-button-secondary" onClick={() => setPlain(!plain)} aria-pressed={plain}>Plain reading mode</button></div>
    <div className="story-spread" data-plain={plain}>
      {snapshot.pages.slice(active, plain ? active + 1 : active + 2).map((page, offset) => <article className="story-paper" key={page.id} aria-label={`Page ${active + offset + 1}`}>
        {!plain && page.art && <img className="story-page-art" src={artSrc(bookId, page.art.id, publication)} alt={page.art.alt} loading="lazy" decoding="async" />}
        {plain && page.art && <p className="story-muted">Illustration: {page.art.alt}</p>}
        <StoryText doc={page.doc} plain={plain} /><footer className="story-page-number">{active + offset + 1}</footer>
      </article>)}
    </div>
    <nav className="story-reader-nav" aria-label="Book pages">
      <button className="story-icon-button" disabled={!active} aria-label="Previous page" onClick={() => setIndex(active - 1)}><ArrowLeft size={19} /></button>
      <span aria-live="polite">Page {active + 1} of {snapshot.pages.length}</span>
      <button className="story-icon-button" disabled={active >= snapshot.pages.length - 1} aria-label="Next page" onClick={() => setIndex(active + 1)}><ArrowRight size={19} /></button>
    </nav>
  </div>
}

export function LibraryReactions({ bookId, publication, initiallyLiked, initialCount }: { bookId: string; publication: string; initiallyLiked: boolean; initialCount: number }) {
  const [liked, setLiked] = useState(initiallyLiked)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [reason, setReason] = useState<keyof typeof reportReasons>('safety')
  async function react(action: 'like' | 'report') {
    setBusy(true); setError(''); setNotice('')
    try {
      await studioRequest(`${api}/${bookId}`, action === 'like' ? { action, publication, liked: !liked } : { action, publication, reason })
      if (action === 'like') setLiked(!liked)
      else { setOpen(false); setNotice('Report sent to your educator.') }
    } catch (err) { setError((err as Error).message) } finally { setBusy(false) }
  }
  return <section className="story-reactions" aria-label="Library actions">
    <div className="story-actions"><button className="portal-button portal-button-secondary" aria-pressed={liked} disabled={busy} onClick={() => react('like')}><Heart size={17} fill={liked ? 'currentColor' : 'none'} aria-hidden="true" /> {liked ? 'Liked' : 'Like'} · {initialCount + Number(liked) - Number(initiallyLiked)}</button>
    <button className="portal-button portal-button-secondary" onClick={() => { setError(''); setOpen(true) }}><Flag size={17} aria-hidden="true" /> Report</button></div>
    {notice && <p role="status">{notice}</p>}{!open && error && <p className="story-error" role="alert">{error}</p>}
    {open && <StoryDialog title="Report this story" onClose={() => { if (!busy) setOpen(false) }}><p className="story-muted">Your educator will review the published story.</p><label className="story-field">Reason<select value={reason} onChange={e => setReason(e.target.value as typeof reason)}>{Object.entries(reportReasons).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>{error && <p className="story-error" role="alert">{error}</p>}<button className="portal-button story-primary" disabled={busy} onClick={() => react('report')}>Send report</button></StoryDialog>}
  </section>
}
