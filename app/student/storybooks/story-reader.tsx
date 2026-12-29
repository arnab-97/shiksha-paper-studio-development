"use client"

import { Fragment, useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, Flag, Heart } from 'lucide-react'
import { plainText, reportReasons, type Art, type StoryDocument, type StorySnapshot } from '@/lib/storybook-schema'
import { api, artSrc, StoryDialog, studioRequest } from './story-controls'

import { StoryPageLayout } from './story-page-layout'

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
  return <div className={plain ? 'story-prose story-plain-text' : 'story-prose'} dir="auto">{plain ? doc.content.map((block, index) => <p key={index}>{plainText(block)}</p>) : doc.content.map(renderNode)}</div>
}
function ReaderImage({ source, alt }: { source: string; alt?: string }) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const active = alt !== undefined

  return <div className="story-reader-art-layer" hidden={!active}>
    {status !== 'ready' && <span className="story-reader-art-message" role="status">
      {status === 'error' ? `Illustration unavailable. ${alt ?? ''}` : 'Loading illustration…'}
    </span>}
    {status !== 'error' && <img
      ref={image => { if (status === 'loading' && image?.complete && image.naturalWidth > 0) setStatus('ready') }}
      src={source}
      alt={alt ?? ''}
      loading="eager"
      decoding="async"
      fetchPriority={active ? 'auto' : 'low'}
      data-ready={status === 'ready'}
      onLoad={() => setStatus('ready')}
      onError={() => setStatus('error')}
    />}
  </div>
}

export function StoryReader({ bookId, snapshot, publication, assetSource, initialPage = 0 }: { bookId: string; snapshot: StorySnapshot; publication?: string; assetSource?: (id: string) => string; initialPage?: number }) {
  const [index, setIndex] = useState(initialPage)
  const [plain, setPlain] = useState(false)
  const [largeText, setLargeText] = useState(false)
  const total = snapshot.pages.length
  if (!total) return <p>Add a page to preview your book.</p>
  const active = Math.max(0, Math.min(index, total - 1))
  const page = snapshot.pages[active]
  const source = assetSource ?? ((id: string) => artSrc(bookId, id, publication))
  const activeSource = !plain && page.art ? source(page.art.id) : undefined
  const nearbySources = new Set<string>()
  if (activeSource) nearbySources.add(activeSource)
  if (!plain) {
    for (const neighbor of [active + 1, active - 1]) {
      const art = snapshot.pages[neighbor]?.art
      if (art) nearbySources.add(source(art.id))
    }
  }
  function turn(delta: number) { setIndex(value => Math.max(0, Math.min(total - 1, value + delta))) }
  return <section className="story-reading" data-large-text={largeText || undefined} aria-label="Storybook reader" tabIndex={0} onKeyDown={event => {
    if (event.altKey || event.ctrlKey || event.metaKey || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return
    event.preventDefault(); turn(event.key === 'ArrowLeft' ? -1 : 1)
  }}>
    <div className="story-reader-title">{assetSource && snapshot.cover ? <img className="story-reader-cover" src={source(snapshot.cover.id)} alt={snapshot.cover.alt} /> : <Cover bookId={bookId} title={snapshot.title} cover={snapshot.cover} publication={publication} thumbnail />}<div><p className="story-kicker">STORYBOOK</p><h2 className="font-serif">{snapshot.title}</h2><p>By {snapshot.byline}</p></div></div>
    <div className="story-reader-tools flex flex-wrap gap-2">
      <button type="button" className="portal-button portal-button-secondary" onClick={() => setPlain(!plain)} aria-pressed={plain}>Plain reading mode</button>
      <button type="button" className="portal-button portal-button-secondary" onClick={() => setLargeText(!largeText)} aria-pressed={largeText}>Larger text</button>
    </div>
    <nav className="story-reader-nav" aria-label="Book pages">
      <button type="button" className="story-icon-button" aria-disabled={!active} aria-label="Previous page" onClick={() => { if (active > 0) turn(-1) }}><ArrowLeft size={19} aria-hidden="true" /></button>
      <span aria-live="polite">Page {active + 1} of {total}</span>
      <button type="button" className="story-icon-button" aria-disabled={active + 1 === total} aria-label="Next page" onClick={() => { if (active + 1 < total) turn(1) }}><ArrowRight size={19} aria-hidden="true" /></button>
    </nav>
    <progress className="story-reading-progress" aria-label="Reading progress" value={active + 1} max={total} />
    <StoryPageLayout page={page} number={active + 1} typography={snapshot.typography} source={activeSource} plain={plain} illustration={
      // Keep the same image element when a prefetched page becomes active. Private art responses are not cached.
      <div className="story-page-art story-reader-art-slot" hidden={!activeSource}>
        {[...nearbySources].map(url => <ReaderImage key={url} source={url} alt={url === activeSource ? page.art?.alt : undefined} />)}
      </div>
    }>
      <div key={`${active}:${plain}`} className="story-page-turn"><StoryText doc={page.doc} plain={plain} /></div>
    </StoryPageLayout>
  </section>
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
