"use client"

import Link, { type LinkProps } from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, ArrowRight, ArrowDown, ArrowUp, BookOpen, Check, Copy, ImagePlus, Plus, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import useSWR from 'swr'
import { appendedDraftPages, blankPage, illustrationPrompt, MAX_PAGES, pagesSchema, placementSchema, plainText, titleSchema, typographySchema, type StoryBook, type StorySnapshot } from '@/lib/storybook-schema'
import { ProseDraftPanel } from './prose-draft'
import { api, artSrc, StoryDialog, studioRequest, StudioRequestError } from './story-controls'
import { StoryPageEditor, type PassageRequest } from './story-page-editor'
import { StoryReader } from './story-reader'
import { StorybookFocus } from './storybook-focus'

type CreditBalance = { text: number; images: number }
type Job = { id: string; kind: string; state: string; canStart?: boolean; canRetryUnconfirmed?: boolean; versioned?: boolean; result: { ready?: number; saved?: number; review?: number; total?: number; start?: number; end?: number; attempt?: number; resume?: boolean; retryAt?: string | null; target?: string; asset?: string; pageIds?: string[]; message?: string | null } | null }
type Jobs = { book: StoryBook; jobs: Job[]; credits: CreditBalance }
const pending = (job: Job) => ['queued', 'processing'].includes(job.state)
type View = 'draft' | 'pages' | 'preview'

export function WritingStudio({ initial, initialView, credits, byline }: { initial: StoryBook; initialView: Exclude<View, 'preview'>; credits: CreditBalance | null; byline: string }) {
  const router = useRouter()
  const endpoint = `${api}/${initial.id}`
  const [book, setBook] = useState(initial)
  const current = useRef(initial)
  const lastSaved = useRef(initial)
  const pagesRegion = useRef<HTMLElement>(null)
  const previewRegion = useRef<HTMLElement>(null)
  const pageSettings = useRef<HTMLDetailsElement>(null)
  const dirty = useRef(false)
  const serial = useRef(0)
  const ongoing = useRef<Promise<StoryBook> | null>(null)
  const [sequence, setSequence] = useState(0)
  const [epoch, setEpoch] = useState(0)
  const [saveState, setSaveState] = useState<'saved' | 'pending' | 'error'>('saved')
  const [saveError, setSaveError] = useState('')
  const [error, setError] = useState('')
  const [active, setActive] = useState(initial.pages[0]?.id ?? '')
  const [view, setView] = useState<View>(initialView)
  const [previewBusy, setPreviewBusy] = useState(false)
  const [preview, setPreview] = useState<(StorySnapshot & { revision: number }) | null>(null)
  const [shareBusy, setShareBusy] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleteBookOpen, setDeleteBookOpen] = useState(false)
  const [deleteBookBusy, setDeleteBookBusy] = useState(false)
  const [deleteBookError, setDeleteBookError] = useState('')
  const [deleteArt, setDeleteArt] = useState<Job | null>(null)
  const [artDeleteBusy, setArtDeleteBusy] = useState(false)
  const [assetOpen, setAssetOpen] = useState(false)
  const [assetPreview, setAssetPreview] = useState(false)
  const [selectedArt, setSelectedArt] = useState('')
  const [artTarget, setArtTarget] = useState('cover')
  const [artScene, setArtScene] = useState('')
  const [artNotes, setArtNotes] = useState('')
  const [alt, setAlt] = useState('')
  const [artBusy, setArtBusy] = useState(false)
  const [artError, setArtError] = useState('')
  const [activeJob, setActiveJob] = useState('')
  const [retryDraft, setRetryDraft] = useState<Job | null>(null)
  const [resumeBusy, setResumeBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const requestIds = useRef(new Map<string, string>())
  const jobFeed = useSWR<Jobs>(`${endpoint}/jobs`, studioRequest, { refreshInterval: latest => latest?.jobs.some(job => pending(job) || !!job.result?.retryAt && Date.parse(job.result.retryAt) > Date.now()) ? 2200 : 0, errorRetryCount: 2 })
  const jobList = jobFeed.data?.jobs ?? []
  const balance = jobFeed.data?.credits ?? credits
  const draft = jobList.find(job => job.kind === 'draft')
  const image = jobList.find(job => job.kind === 'image' && pending(job))
  const images = jobList.filter(job => job.kind === 'image' && job.state === 'done' && job.result?.asset)
  const index = Math.max(0, book.pages.findIndex(page => page.id === active))
  const page = book.pages[index]
  const draftActive = !!draft && pending(draft)
  const plan = draft?.result
  const draftReady = !!plan?.total && plan.ready === plan.total
  const savedDraft = plan?.saved ?? plan?.pageIds?.filter(id => book.pages.some(item => item.id === id)).length ?? 0
  const draftPagesMissing = draft?.versioned ? !!plan?.review : !!plan?.pageIds?.some(id => !book.pages.some(item => item.id === id))
  const waiting = !!plan?.retryAt && Date.parse(plan.retryAt) > Date.now()
  const resumeDraft = draft?.canStart || (!draftActive && (draft?.versioned ? !!plan?.resume : draft?.state === 'done' && !draftReady && !plan?.attempt && !!book.approved_brief_id))
  const currentStage = view === 'preview' ? 2 : view === 'pages' ? 1 : 0
  const imageTarget = assetPreview ? 'preview' : artTarget
  const imageScene = assetPreview && artScene !== '' ? Number(artScene) : undefined
  const artPrompt = illustrationPrompt(book, { target: imageTarget, direction: artNotes, scene: imageScene })

  const replace = useCallback((next: StoryBook, reset = false) => {
    current.current = next; lastSaved.current = next; dirty.current = false
    setBook(next); setSaveState('saved'); setSaveError('')
    if (reset) setEpoch(value => value + 1)
  }, [])
  useEffect(() => {
    const latest = jobFeed.data?.book
    if (latest && !dirty.current && !ongoing.current && latest.revision > current.current.revision) {
      const displayed = current.current.pages.find(item => item.id === page?.id)
      const incoming = latest.pages.find(item => item.id === page?.id)
      replace(latest, JSON.stringify(displayed?.doc) !== JSON.stringify(incoming?.doc))
    }
  }, [jobFeed.data, page?.id, replace, saveState])
  const change = useCallback((update: (draft: StoryBook) => StoryBook) => {
    const next = update(current.current)
    current.current = next
    dirty.current = true
    serial.current++
    setBook(next); setSequence(serial.current); setSaveState('pending'); setSaveError('')
  }, [])
  const flush = useCallback((): Promise<StoryBook> => {
    if (ongoing.current) return ongoing.current
    if (!dirty.current) return Promise.resolve(current.current)
    setSaveState('pending')
    setSaveError('')
    const work = (async () => {
      let reconciled = false
      while (dirty.current) {
        const next = current.current
        const savedAt = serial.current
        if (!titleSchema.safeParse(next.title).success || !pagesSchema.safeParse(next.pages).success) throw new Error('Use a title and supported page formatting. Try shorter pages or simpler lists.')
        let result: { book: StoryBook }
        try {
          result = await studioRequest(endpoint, { action: 'save', title: next.title, pages: next.pages, cover: next.cover, typography: next.typography, revision: next.revision })
        } catch (err) {
          if (reconciled || !(err instanceof StudioRequestError) || err.status !== 409) throw err
          const { book: latest } = await studioRequest<{ book: StoryBook }>(endpoint)
          const appended = appendedDraftPages(lastSaved.current, latest)
          if (!appended.length) throw err
          reconciled = true
          const local = current.current
          const ids = new Set(local.pages.map(item => item.id))
          lastSaved.current = latest
          current.current = { ...latest, title: local.title, cover: local.cover, typography: local.typography, pages: [...local.pages, ...appended.filter(item => !ids.has(item.id))] }
          setBook(current.current)
          continue
        }
        if (savedAt === serial.current) replace(result.book)
        else {
          lastSaved.current = result.book
          current.current = { ...current.current, revision: result.book.revision }
          setBook(current.current)
        }
      }
      return current.current
    })().catch(err => { setSaveState('error'); setSaveError((err as Error).message); throw err }).finally(() => { ongoing.current = null })
    ongoing.current = work
    return work
  }, [endpoint, replace])
  useEffect(() => {
    if (!dirty.current) return
    const timeout = window.setTimeout(() => void flush().catch(() => {}), 650)
    return () => window.clearTimeout(timeout)
  }, [sequence, flush])
  useEffect(() => {
    function beforeUnload(event: BeforeUnloadEvent) { if (dirty.current) { event.preventDefault(); event.returnValue = '' } }
    window.addEventListener('beforeunload', beforeUnload)
    return () => window.removeEventListener('beforeunload', beforeUnload)
  }, [])

  async function ai<T>(input: Record<string, unknown>) {
    const snapshot = await flush()
    const key = JSON.stringify({ ...input, revision: snapshot.revision })
    const id = requestIds.current.get(key) ?? crypto.randomUUID()
    requestIds.current.set(key, id)
    try {
      const response = await studioRequest<{ id: string; result?: T & { message?: string }; state?: string }>(`${endpoint}/jobs`, { ...input, id, revision: snapshot.revision })
      if (response.state === 'failed') {
        requestIds.current.delete(key)
        throw new Error(response.result?.message ?? 'AI couldn’t complete this request. Your writing was not changed.')
      }
      if (response.state === 'uncertain' || response.state === 'processing') throw new Error('AI hasn’t confirmed a result. The same request won’t be charged again.')
      if (response.result) requestIds.current.delete(key)
      return response
    } catch (err) {
      if (err instanceof StudioRequestError && err.status < 500) requestIds.current.delete(key)
      throw err
    } finally { await jobFeed.mutate().catch(() => undefined) }
  }
  async function addProse(id: string) {
    const snapshot = await flush()
    const { book: updated } = await studioRequest<{ book: StoryBook }>(`${api}/prose/${initial.id}`, { action: 'add', draft: id, revision: snapshot.revision })
    if (updated.revision > current.current.revision) {
      if (dirty.current) {
        const local = current.current
        if (local.revision !== snapshot.revision) throw new Error('The book changed while the story was being added. Review the latest version before saving.')
        const appended = updated.pages.slice(snapshot.pages.length)
        lastSaved.current = updated
        current.current = { ...updated, title: local.title, cover: local.cover, typography: local.typography, pages: [...local.pages, ...appended] }
        setBook(current.current)
        setSequence(++serial.current)
      } else replace(updated)
    }
    setNotice('Story added to the book. Your existing pages were kept.')
    void jobFeed.mutate()
  }
  async function selectedText(selection: PassageRequest) {
    const revision = (await flush()).revision
    const result = await ai<{ replacement: string[] }>({ kind: 'edit', ...selection })
    if (!result.result) throw new Error('No suggestion is available yet.')
    return { replacement: result.result.replacement, revision }
  }
  const leave: NonNullable<LinkProps['onNavigate']> = event => {
    if (!dirty.current) return
    event.preventDefault()
    void flush().then(() => router.push('/student/storybooks')).catch(() => {})
  }
  function openPages() {
    setView('pages')
    requestAnimationFrame(() => pagesRegion.current?.focus())
  }
  async function showPreview() {
    if (previewBusy) return
    setError(''); setPreviewBusy(true)
    try {
      const saved = await flush()
      setPreview({ title: saved.title, cover: saved.cover, pages: saved.pages, typography: saved.typography, byline, revision: saved.revision })
      setView('preview')
      requestAnimationFrame(() => previewRegion.current?.focus())
    } catch (err) { setError((err as Error).message) }
    finally { setPreviewBusy(false) }
  }
  async function share(action: 'publish' | 'unpublish') {
    if (shareBusy) return
    setShareBusy(true); setError(''); setNotice('')
    try {
      if (action === 'publish') {
        if (!preview) { await showPreview(); return }
        let saved: StoryBook
        try { saved = await flush() }
        catch (err) { setError((err as Error).message); return }
        if (saved.revision !== preview.revision) {
          setPreview({ title: saved.title, cover: saved.cover, pages: saved.pages, typography: saved.typography, byline, revision: saved.revision })
          setError('Your latest edits are now in the preview. Review it, then press Publish again.')
          return
        }
        try {
          const response = await studioRequest<{ book: StoryBook }>(endpoint, { action, revision: saved.revision })
          replace(response.book); setPreview(null); setView('pages'); setNotice('Published to School Library.')
        } catch (err) {
          if (err instanceof StudioRequestError && err.status === 409) {
            const { book: latest } = await studioRequest<{ book: StoryBook }>(endpoint)
            replace(latest)
            setPreview({ title: latest.title, cover: latest.cover, pages: latest.pages, typography: latest.typography, byline, revision: latest.revision })
            setError('Your book changed, so the preview was refreshed. Check it, then press Publish again.')
            return
          }
          throw err
        }
      } else if (action === 'unpublish' && book.published_id) {
        await studioRequest(endpoint, { action, publication: book.published_id })
        current.current = { ...current.current, published_id: null }; setBook(current.current); setNotice('Removed from School Library.')
      }
    } catch (err) { setError((err as Error).message) } finally { setShareBusy(false) }
  }
  function add(duplicate: boolean) {
    if (current.current.pages.length >= MAX_PAGES) return
    const id = crypto.randomUUID()
    change(value => {
      const pages = [...value.pages]; pages.splice(index + (pages.length ? 1 : 0), 0, duplicate && page ? { ...page, id } : blankPage(id))
      return { ...value, pages }
    }); setActive(id)
  }
  function move(delta: number) {
    if (!page) return
    change(value => { const pages = [...value.pages]; [pages[index], pages[index + delta]] = [pages[index + delta], pages[index]]; return { ...value, pages } })
  }
  function erase() {
    change(value => ({ ...value, pages: value.pages.filter(item => item.id !== page.id) })); setActive(book.pages[index + 1]?.id ?? book.pages[index - 1]?.id ?? ''); setDeleteOpen(false)
  }
  async function removeBook() {
    if (deleteBookBusy) return
    setDeleteBookBusy(true); setDeleteBookError('')
    try {
      await flush().catch(() => undefined)
      await studioRequest(`${endpoint}/delete`, {})
      dirty.current = false
      setDeleteBookOpen(false)
      router.push('/student/storybooks')
      router.refresh()
    } catch (err) { setDeleteBookError((err as Error).message) }
    finally { setDeleteBookBusy(false) }
  }
  async function removeArt(job: Job) {
    const asset = job.result?.asset
    if (!asset || artDeleteBusy) return
    setArtDeleteBusy(true); setArtError('')
    try {
      await flush()
      const result = await studioRequest<{ book: StoryBook; asset: string }>(`${endpoint}/delete`, { asset })
      replace(result.book, true)
      setSelectedArt(current => current === asset ? '' : current)
      setActiveJob(current => current === job.id ? '' : current)
      setDeleteArt(null)
      setAlt('')
      setNotice('Illustration deleted.')
      await jobFeed.mutate()
    } catch (err) {
      setDeleteArt(null)
      setArtError((err as Error).message)
    } finally { setArtDeleteBusy(false) }
  }
  function openArt(isPreview = false) {
    setArtError(''); setDeleteArt(null); setArtDeleteBusy(false); setAssetPreview(isPreview); setArtTarget(isPreview || !page ? 'cover' : page.id); setArtScene(''); setArtNotes(''); setSelectedArt(''); setActiveJob(''); setAlt(''); setAssetOpen(true)
  }
  async function generateArt() {
    setArtBusy(true); setArtError(''); setActiveJob('')
    try {
      const result = await ai({ kind: 'image', target: imageTarget, direction: artNotes, ...(imageScene !== undefined ? { scene: imageScene } : {}) })
      setSelectedArt(''); setAlt(''); setActiveJob(result.id); setArtNotes('')
    } catch (err) { setArtError((err as Error).message) } finally { setArtBusy(false) }
  }
  const autoArt = images.find(job => job.id === activeJob)?.result?.asset
  const latestArt = jobList.find(job => job.kind === 'image' && (!activeJob || job.id === activeJob))
  const failedArt = latestArt && ['failed', 'uncertain'].includes(latestArt.state) ? latestArt : null
  const pickedArt = selectedArt || autoArt
  function placeArt() {
    if (!pickedArt || !alt.trim()) return
    const art = { id: pickedArt, alt: alt.trim() }
    change(value => artTarget === 'cover' ? { ...value, cover: art } : { ...value, pages: value.pages.map(item => item.id === artTarget ? { ...item, art } : item) })
    setAssetOpen(false); setActiveJob('')
  }
  async function resume(job: Job, illustration = false, retryUnconfirmed = false) {
    if (illustration) { setArtBusy(true); setArtError('') }
    else { setResumeBusy(true); setError(''); setRetryDraft(null) }
    try {
      await studioRequest(`${endpoint}/resume`, {
        job: job.id,
        ...(job.versioned ? { attempt: job.result?.attempt ?? 0 } : {}),
        ...(retryUnconfirmed ? { retryUnconfirmed: true } : {}),
      })
    } catch (err) { (illustration ? setArtError : setError)((err as Error).message) }
    finally {
      await jobFeed.mutate().catch(() => undefined)
      if (illustration) setArtBusy(false)
      else setResumeBusy(false)
    }
  }
  async function importDraft() {
    if (!draft) return
    setError('')
    try { const snapshot = await flush(); const result = await studioRequest<{ book: StoryBook }>(endpoint, { action: 'import', revision: snapshot.revision, job: draft.id }); replace(result.book, true); setNotice('Available draft pages added. Your existing pages were kept.') }
    catch (err) { setError((err as Error).message) }
  }
  return <StorybookFocus mode="Writing Studio" onBack={leave}><div className="story-work">
    <Link href="/student/storybooks" className="story-back" onNavigate={leave}><ArrowLeft size={17} aria-hidden="true" /> My Books</Link>
    <header className="story-work-title"><div><p className="story-kicker">THE WRITING ROOM</p><h1 className="font-serif">Writing Studio</h1></div><div><div className="story-credit-pair" aria-label="Storybook AI credits remaining"><span>Text <strong>{balance?.text ?? '—'}</strong></span><span>Image <strong>{balance?.images ?? '—'}</strong></span></div><p className="story-credit">{balance ? 'Daily credits · midnight India time' : 'Credit balance unavailable'}</p></div></header>
    {book.mode === 'guided' && <ol className="story-steps" aria-label="Guided book steps">{['Idea & draft', 'Make it a book', 'Preview & share'].map((label, step) => <li key={label} aria-current={step === currentStage ? 'step' : undefined}>{step > 0 && <ArrowRight size={14} aria-hidden="true" />}{label}</li>)}</ol>}
    <div className="story-view-control" role="group" aria-label="Studio view">
      {book.mode === 'guided' && <button type="button" aria-pressed={view === 'draft'} disabled={previewBusy || shareBusy} onClick={() => { setError(''); setView('draft') }}>Draft</button>}
      <button type="button" aria-pressed={view === 'pages'} disabled={previewBusy || shareBusy} onClick={() => { setError(''); openPages() }}>Pages</button>
      <button type="button" aria-pressed={view === 'preview'} disabled={previewBusy || shareBusy} onClick={() => void showPreview()}>Preview</button>
    </div>
    <div className="story-actions" aria-label="Draft save status">
      <span className="story-status" role="status">{saveState === 'saved' ? 'Draft saved' : saveState === 'pending' ? 'Saving draft…' : 'Draft not saved'}</span>
      {saveState === 'error' && <button type="button" className="portal-button portal-button-secondary" onClick={() => void flush().catch(() => {})}>Retry save</button>}
      <button type="button" className="portal-button portal-button-secondary" onClick={() => { setDeleteBookError(''); setDeleteBookOpen(true) }}><Trash2 size={16} aria-hidden="true" /> Delete book</button>
    </div>
    {saveError && <p role="alert" className="story-error">{saveError}</p>}{error && view !== 'preview' && <p role="alert" className="story-error">{error}</p>}{notice && <p role="status" className="story-status">{notice}</p>}
    <div className="story-work-pane" hidden={view !== 'draft'}>
    {book.mode === 'guided' && <ProseDraftPanel endpoint={`${api}/prose/${initial.id}`} idea={initial.storyboard?.premise ?? ''} language={initial.storyboard?.language} tone={initial.storyboard?.tone} credits={balance?.text ?? null} legacyActive={draftActive} onAdd={addProse} onCreditsChange={() => { void jobFeed.mutate() }} onPages={openPages} />}
    {draft && <details className="story-panel" open={draftActive || undefined}><summary>Earlier page draft</summary><div className="story-job">
      <div aria-live="polite"><strong>{draftReady ? draftPagesMissing ? 'Generated pages ready to add' : 'Draft ready' : waiting ? 'Waiting for the AI service' : draftActive ? plan?.start ? `Writing ${plan.start === plan.end ? `page ${plan.start}` : `pages ${plan.start}–${plan.end}`} of ${plan.total}` : 'Starting your approved draft' : draft.state === 'uncertain' ? 'The next AI result is unconfirmed' : 'Draft paused'}</strong>
      <p>{plan?.total ? `${savedDraft} of ${plan.total} pages saved to this book.` : draftActive ? 'You can leave this page and come back.' : 'Your saved writing is unchanged.'}</p>
      {plan?.total ? <progress className="story-progress" value={savedDraft} max={plan.total} aria-label="Draft pages saved" /> : null}
      {plan?.message && <p>{plan.message}</p>}{draftPagesMissing && <p>{plan?.review ? `${plan.review} generated ${plan.review === 1 ? 'page can' : 'pages can'} be added after your current pages.` : 'You can add generated pages after your current pages.'} Your edits stay in place.</p>}</div>
      <div className="story-actions">
        {draft.canRetryUnconfirmed ? <button className="portal-button story-primary" disabled={resumeBusy || waiting} onClick={() => setRetryDraft(draft)}>{resumeBusy ? 'Starting retry…' : 'Resume remaining pages'}</button>
          : resumeDraft && <button className="portal-button story-primary" disabled={resumeBusy || waiting} onClick={() => resume(draft)}>{resumeBusy ? 'Resuming…' : draft.canStart ? 'Retry starting draft' : 'Resume remaining pages'}</button>}
        {draftPagesMissing && <button className="portal-button portal-button-secondary" onClick={importDraft}>Add generated pages</button>}
        {!draftActive && !draftReady && !draftPagesMissing && <button className="portal-button portal-button-secondary" onClick={openPages}>Continue writing by hand</button>}
        {draftReady && !draftPagesMissing && <button className="portal-button portal-button-secondary" onClick={openPages}>Open book pages</button>}
      </div>
    </div></details>}
    {retryDraft && <StoryDialog title="Retry the unconfirmed pages?" onClose={() => setRetryDraft(null)}>
      <p>The AI service may already have processed the last request, but it didn&apos;t return a confirmed result. Retrying may send that work again. Your saved pages and edits will stay as they are, and no additional Storybook credit will be used.</p>
      <div className="story-actions">
        <button type="button" className="portal-button portal-button-secondary" autoFocus onClick={() => setRetryDraft(null)}>Cancel</button>
        <button type="button" className="portal-button story-primary" onClick={() => resume(retryDraft, false, true)}>Retry unconfirmed pages</button>
      </div>
    </StoryDialog>}
    </div>
    <div className="story-work-pane" hidden={view !== 'pages'}>
    <div className="story-top-controls"><label className="story-field">Book title<input maxLength={100} required value={book.title} onChange={event => change(value => ({ ...value, title: event.target.value }))} /></label></div>
    <div className="story-work-grid"><section className="story-desk" aria-label="Book pages" tabIndex={-1} ref={pagesRegion}>
      {book.pages.length > 0 && <>
        <nav className="story-film" aria-label="Page filmstrip">{book.pages.map((item, number) => <button key={item.id} type="button" aria-label={`Page ${number + 1}`} aria-current={item.id === page?.id ? 'page' : undefined} onClick={() => setActive(item.id)}><strong>{String(number + 1).padStart(2, '0')}</strong>{item.art ? <img src={artSrc(book.id, item.art.id, undefined, true)} alt="" loading="lazy" /> : <span>{plainText(item.doc).trim() || 'Blank page'}</span>}</button>)}</nav>
        <label className="story-field story-page-picker">Page<select value={page?.id ?? ''} onChange={event => setActive(event.target.value)}>{book.pages.map((item, number) => <option key={item.id} value={item.id}>Page {number + 1}</option>)}</select></label>
      </>}
      <div className="story-actions" role="group" aria-label="Page actions">
        <button className="portal-button portal-button-secondary" disabled={book.pages.length >= MAX_PAGES} onClick={() => add(false)}><Plus size={16} aria-hidden="true" /> Add page</button>
        <button type="button" className="story-layout-shortcut portal-button portal-button-secondary" aria-controls="story-page-settings" onClick={() => { const panel = pageSettings.current; if (panel) { panel.open = true; panel.querySelector('summary')?.focus() } }}>Art &amp; layout</button>
        {page && <><button className="story-icon-button" title="Duplicate page" aria-label="Duplicate page" disabled={book.pages.length >= MAX_PAGES} onClick={() => add(true)}><Copy size={17} /></button><button className="story-icon-button" title="Move page earlier" aria-label="Move page earlier" disabled={index === 0} onClick={() => move(-1)}><ArrowUp size={17} /></button><button className="story-icon-button" title="Move page later" aria-label="Move page later" disabled={index === book.pages.length - 1} onClick={() => move(1)}><ArrowDown size={17} /></button><button className="story-icon-button" title="Delete page" aria-label="Delete page" onClick={() => setDeleteOpen(true)}><Trash2 size={17} /></button></>}
      </div>
      {page ? <StoryPageEditor key={`${page.id}:${epoch}`} page={page} index={index} typography={book.typography} source={page.art ? artSrc(book.id, page.art.id) : undefined} update={doc => change(value => ({ ...value, pages: value.pages.map(item => item.id === page.id ? { ...item, doc } : item) }))} suggest={selectedText} unavailable={!balance?.text} isCurrent={revision => !dirty.current && current.current.revision === revision && !(jobFeed.data?.book.revision && jobFeed.data.book.revision > revision)} /> : <div className="story-empty"><span><BookOpen size={23} aria-hidden="true" /></span><h3 className="font-serif">A book begins with a page</h3><p>Add a blank page to write on your own.</p></div>}
    </section><aside className="story-side" aria-label="Illustrations and sharing">
      <details id="story-page-settings" ref={pageSettings} className="story-panel story-page-settings"><summary className="font-serif">Illustration &amp; layout</summary><div className="story-fields">
        <label className="story-field">Book typography<select value={book.typography} onChange={event => { const typography = typographySchema.parse(event.target.value); change(value => ({ ...value, typography })) }}><option value="classic">Classic</option><option value="easy">Easy read</option></select></label>
        {page && <label className="story-field">Page {index + 1} illustration placement<select value={page.placement ?? 'top'} onChange={event => { const placement = placementSchema.parse(event.target.value); change(value => ({ ...value, pages: value.pages.map(item => item.id === page.id ? { ...item, placement } : item) })) }}><option value="top">Top</option><option value="left">Left</option><option value="right">Right</option></select></label>}
        <p className="story-muted">Reuse saved art for free. Only new illustrations use image credits.</p>
        <div className="story-actions"><button className="portal-button portal-button-secondary" onClick={() => openArt()}><ImagePlus size={17} aria-hidden="true" /> Open illustration tools</button>{book.storyboard && <button className="portal-button portal-button-secondary" onClick={() => openArt(true)}>Preview storyboard art</button>}{page?.art && <button className="portal-button portal-button-secondary" onClick={() => change(value => ({ ...value, pages: value.pages.map(item => item.id === page.id ? { ...item, art: null } : item) }))}>Remove page art</button>}</div>
        {image && <p className="story-status" role="status">An illustration is being made…</p>}
      </div></details>
      {book.published_id && <section className="story-panel"><h2 className="font-serif">{book.hidden ? 'Hidden by an educator' : 'In the School Library'}</h2><p className="story-muted">Edits in this studio stay private until you publish again.</p><div className="story-actions">{!book.hidden && <Link className="story-back" href={`/student/storybooks/read/${book.id}`}>Open published book</Link>}<button className="portal-button portal-button-secondary" disabled={shareBusy} onClick={() => share('unpublish')}>Unpublish</button></div></section>}
    </aside></div></div>
    {deleteOpen && <StoryDialog title="Delete this page?" onClose={() => setDeleteOpen(false)}><p>This removes page {index + 1} from your draft, not from any published copy.</p><div className="story-actions"><button className="portal-button portal-button-secondary" onClick={() => setDeleteOpen(false)}>Keep page</button><button className="portal-button story-primary" onClick={erase}>Delete page</button></div></StoryDialog>}
    {deleteBookOpen && <StoryDialog title="Delete this book?" onClose={() => { if (!deleteBookBusy) setDeleteBookOpen(false) }}>
      <p>This permanently deletes “{book.title || 'Untitled story'}” from your shelf, along with its pages, illustrations, and generated drafts.{book.published_id ? ' It will also be removed from the School Library.' : ''} Credits already used today stay counted.</p>
      {deleteBookError && <p role="alert" className="story-error">{deleteBookError}</p>}
      <div className="story-actions"><button type="button" className="portal-button portal-button-secondary" autoFocus disabled={deleteBookBusy} onClick={() => setDeleteBookOpen(false)}>Keep book</button><button type="button" className="portal-button story-primary" disabled={deleteBookBusy} onClick={() => void removeBook()}><Trash2 size={16} aria-hidden="true" />{deleteBookBusy ? 'Deleting…' : 'Delete book'}</button></div>
    </StoryDialog>}
    {view === 'preview' && preview && <section ref={previewRegion} tabIndex={-1} className="story-panel story-saved-preview" aria-label="Book preview and sharing"><StoryReader key={preview.revision} bookId={book.id} snapshot={preview} initialPage={index} /><p className="story-muted">Publishing shares this exact preview with active students on your educator&apos;s roster. Your byline is <strong>{byline}</strong>.</p>{error && <p role="alert" className="story-error">{error}</p>}<div className="story-actions"><button className="portal-button story-primary" aria-busy={shareBusy} disabled={shareBusy || !preview.pages.length || book.hidden} onClick={() => share('publish')}>{shareBusy ? 'Checking and publishing…' : 'Publish to School Library'}</button></div></section>}
    {assetOpen && <StoryDialog title={assetPreview ? 'Storyboard art preview' : 'Illustration tools'} onClose={() => setAssetOpen(false)}>
      {assetPreview && <p className="story-muted">Preview the art direction for one credit. You can use the resulting image in your book later.</p>}
      <label className="story-field">{assetPreview ? 'Sketch framing' : 'Place illustration on'}{assetPreview ? <select value={artScene} onChange={event => setArtScene(event.target.value)}><option value="">Cover sketch</option>{book.storyboard?.scenes.map((_, i) => <option key={i} value={i}>Scene {i + 1} sketch</option>)}</select> : <select value={artTarget} onChange={event => setArtTarget(event.target.value)}><option value="cover">Book cover</option>{book.pages.map((item, i) => <option key={item.id} value={item.id}>Page {i + 1}</option>)}</select>}</label>
      {assetPreview && <figure className="story-framing"><div className="story-framing-sketch" aria-hidden="true"><span>Picture area</span><span>{artScene === '' ? 'Title area' : 'Reading area'}</span></div><figcaption><strong>Framing sketch · No credits</strong><p>{artScene === '' ? book.storyboard?.cover : book.storyboard?.scenes[Number(artScene)]?.art}</p></figcaption></figure>}
      {!assetPreview && artTarget !== 'cover' && <p className="story-muted">The illustration uses the writing on your chosen page. Pick a direction or describe what you see. No credits are used until you generate.</p>}
      <label className="story-field">Art direction<textarea maxLength={450} value={artNotes} onChange={event => setArtNotes(event.target.value)} placeholder="Describe the scene, colours and mood…" /></label>
      {!assetPreview && <div className="story-actions" role="group" aria-label="Art direction ideas">{['Show the main action', 'Focus on the setting', 'Draw a close-up'].map(direction => <button className="portal-button portal-button-secondary" type="button" key={direction} aria-pressed={artNotes === direction} onClick={() => setArtNotes(direction)}>{direction}</button>)}</div>}
      {!artPrompt && <p className="story-muted">Describe the picture you want before generating it.</p>}
      <button className="portal-button story-primary" disabled={artBusy || !!image || !balance?.images || !artPrompt} onClick={generateArt}>{artBusy || image ? 'Making an illustration…' : 'Generate illustration · 1 image credit'}</button>
      {image?.canStart && <button className="portal-button portal-button-secondary" disabled={artBusy} onClick={() => resume(image, true)}>Retry starting this illustration</button>}
      {failedArt && <p className="story-error" role="status">{failedArt.result?.message ?? 'AI couldn’t confirm a usable illustration. Any previous artwork is unchanged.'}</p>}
      {images.length > 0 && <div className="story-art-list" role="group" aria-label="Saved illustrations">{images.map((job, number) => <div className="story-art-item" key={job.id}>
        <button type="button" aria-label={`Preview artwork ${number + 1}`} aria-pressed={pickedArt === job.result?.asset} onClick={() => { setSelectedArt(job.result?.asset ?? ''); setDeleteArt(null); setArtError('') }}><img src={artSrc(book.id, job.result!.asset!, undefined, true)} alt="" loading="lazy" /></button>
        <button type="button" className="story-art-delete" aria-label={`Delete artwork ${number + 1}`} title="Delete illustration" disabled={artDeleteBusy} onClick={() => { setArtError(''); setDeleteArt(job) }}><Trash2 size={14} aria-hidden="true" /></button>
      </div>)}</div>}
      {deleteArt && <div className="story-delete-confirm" role="group" aria-label="Confirm illustration deletion">
        <p className="story-muted">Delete this illustration? It will be removed from your saved illustrations and from any page or cover that uses it. Image credits already used today stay counted.</p>
        <div className="story-actions"><button type="button" className="portal-button portal-button-secondary" autoFocus disabled={artDeleteBusy} onClick={() => setDeleteArt(null)}>Keep illustration</button><button type="button" className="portal-button story-primary" disabled={artDeleteBusy} onClick={() => void removeArt(deleteArt)}><Trash2 size={16} aria-hidden="true" />{artDeleteBusy ? 'Deleting…' : 'Delete illustration'}</button></div>
      </div>}
      {pickedArt && <><img className="story-page-art" src={artSrc(book.id, pickedArt)} alt={alt || 'Generated art preview'} />{!assetPreview && <><label className="story-field">Describe this image for readers<textarea maxLength={240} value={alt} onChange={event => setAlt(event.target.value)} /></label><div className="story-actions"><button className="portal-button story-primary" disabled={!alt.trim() || artDeleteBusy} onClick={placeArt}><Check size={17} aria-hidden="true" /> Place in book</button><button type="button" className="portal-button portal-button-secondary" disabled={artDeleteBusy} onClick={() => { const job = images.find(item => item.result?.asset === pickedArt); if (job) { setArtError(''); setDeleteArt(job) } }}><Trash2 size={16} aria-hidden="true" /> Delete illustration</button></div></>}</>}
      {!assetPreview && artTarget === 'cover' && book.cover && <button className="portal-button portal-button-secondary" onClick={() => { change(value => ({ ...value, cover: null })); setAssetOpen(false) }}>Remove current cover art</button>}
      {artError && <p role="alert" className="story-error">{artError}</p>}
    </StoryDialog>}
  </div></StorybookFocus>
}
