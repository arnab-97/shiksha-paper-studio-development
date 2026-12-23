'use client'

import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { ImagePlus, LockKeyhole, Send, Sparkles, X } from 'lucide-react'
import useSWR from 'swr'
import { Button } from '@/components/ui/button'
import { communityDisplayName, communityImageLimit, postKinds, subjects, type Draft, type Member, type OnSubmitted, type Submission, type SubmissionResult } from '@/lib/community/types'
import type { StoryDocument } from '@/lib/storybook-schema'
import { communityRequest, RequestError } from './request'
import { CommunityEditor } from './rich-editor'
import { imagePath } from './content'

const emptyDraft: Draft = { title: '', body: '', subject: subjects[0], kind: postKinds[0] }
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit' })
const fieldStyle = 'w-full rounded-lg border border-input bg-background px-3 py-2.5 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring'

function textDocument(body: string): StoryDocument {
  return { type: 'doc', content: body.split('\n').map(text => ({ type: 'paragraph', ...(text ? { content: [{ type: 'text', text }] } : {}) })) }
}

function encodeFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
    reader.onerror = () => reject(new Error('The image could not be read. Please choose it again.'))
    reader.onabort = reader.onerror
    reader.readAsDataURL(file)
  })
}

export function Composer({ member, retryAt, target, edit, onSubmitted, onClose }: {
  member: Member; retryAt: string | null; target?: { id: string; depth: number }; edit?: Submission;
  onSubmitted: OnSubmitted; onClose?: () => void;
}) {
  const formId = useId()
  const contextId = edit?.id ?? target?.id
  const isPost = edit ? edit.depth === 0 : !target
  const description = isPost ? 'Post' : (edit?.depth ?? ((target?.depth ?? 0) + 1)) === 2 ? 'Reply' : 'Comment'
  const [values, setValues] = useState<Draft>({ ...emptyDraft, title: edit?.title ?? '', body: edit?.body ?? '', subject: edit?.subject ?? subjects[0], kind: edit?.kind ?? postKinds[0], document: edit?.document ?? undefined })
  const [editorVersion, setEditorVersion] = useState(0)
  const [editorInitial, setEditorInitial] = useState(() => values.document ?? textDocument(values.body))
  const [state, setState] = useState<'idle' | 'submitting' | 'draft'>('idle')
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState('')
  const [alt, setAlt] = useState('')
  const [keepImage, setKeepImage] = useState(!!edit?.image)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [idea, setIdea] = useState<{ title: string; body: string } | null>(null)
  const [generating, setGenerating] = useState(false)
  const [ideaError, setIdeaError] = useState('')
  const [localRetry, setLocalRetry] = useState<string | null>(null)
  const [time, setTime] = useState(() => Date.now())
  const activeRetry = [localRetry, retryAt].filter((value): value is string => !!value).sort().at(-1)
  const wait = !!activeRetry && Date.parse(activeRetry) > time
  const requestKey = useRef<string | null>(null)
  const upload = useRef<HTMLInputElement>(null)
  const draftQuery = contextId ? `draft?id=${contextId}` : 'draft'
  const { data: saved, mutate: updateDraft } = useSWR([member.cacheKey, draftQuery], () => communityRequest<{ draft: Draft | null }>(member.role, draftQuery), { revalidateOnFocus: false, shouldRetryOnError: false })

  useEffect(() => {
    if (!wait) return
    const timer = window.setInterval(() => setTime(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [wait])

  useEffect(() => {
    if (!file) return
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  function change<K extends keyof Draft>(key: K, value: Draft[K]) {
    requestKey.current = null
    setValues(previous => ({ ...previous, [key]: value }))
  }

  function changeImage(next: File | null) {
    requestKey.current = null
    setError('')
    if (next && (!/\.(?:jpe?g|png|webp)$/i.test(next.name) || next.size > communityImageLimit || !next.size)) {
      setError('Choose a JPG, PNG, or WebP image up to 2 MB.')
      return
    }
    setPreview(''); setFile(next); setKeepImage(false); setAlt('')
  }

  function resetEditor(draft: Draft) {
    requestKey.current = null
    setValues(draft)
    setEditorInitial(draft.document ?? textDocument(draft.body))
    setEditorVersion(version => version + 1)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (state !== 'idle' || wait) return
    if (!values.body.trim() || values.body.length > 2500) { setError('Write between 1 and 2,500 characters.'); return }
    if (file && !alt.trim()) { setError('Add a short description for your image.'); return }
    setState('submitting'); setError(''); setNotice('')
    const requestId = requestKey.current ??= crypto.randomUUID()
    try {
      const result = await communityRequest<SubmissionResult>(member.role, 'submit', {
        requestId, body: values.body, document: values.document,
        ...(isPost ? { title: values.title, kind: values.kind, subject: values.subject } : {}),
        ...(edit ? { edit: edit.id } : target ? { target: target.id } : {}),
        ...(file ? { image: { data: await encodeFile(file), alt } } : keepImage ? { keepImage: true } : {}),
      })
      void updateDraft({ draft: null }, { revalidate: false })
      resetEditor(emptyDraft)
      changeImage(null)
      onSubmitted(result, description)
    } catch (cause) {
      if (cause instanceof RequestError && cause.retryAt) { setLocalRetry(cause.retryAt); setTime(Date.now()) }
      setError(cause instanceof Error ? cause.message : 'Could not publish this item.')
    } finally { setState('idle') }
  }

  async function save() {
    setState('draft'); setError(''); setNotice('')
    try {
      await communityRequest(member.role, 'draft', { ...(contextId ? { id: contextId } : {}), draft: values })
      await updateDraft({ draft: values }, { revalidate: false })
      setNotice('Private text draft saved for 24 hours. New images are not saved to drafts.')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save your draft.') }
    finally { setState('idle') }
  }

  async function generateIdea() {
    setGenerating(true); setIdea(null); setIdeaError('')
    try {
      setIdea(await communityRequest<{ title: string; body: string }>(member.role, 'idea', { subject: values.subject, kind: values.kind }))
    } catch (cause) { setIdeaError(cause instanceof Error ? cause.message : 'Could not generate an idea.') }
    finally { setGenerating(false) }
  }

  const existingImage = keepImage ? edit?.image : null
  const imgSource = file ? preview : existingImage ? imagePath(member.role, existingImage.revisionId) : ''
  const label = isPost ? 'Your question or idea' : description
  return <form onSubmit={submit} aria-labelledby={`${formId}-title`} className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-sm sm:p-6">
    <div className="flex items-start justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-1">
        <h2 id={`${formId}-title`} className="text-balance text-lg font-semibold">{edit ? 'Edit draft' : isPost ? 'Start a study discussion' : `Write a ${description.toLowerCase()}`}</h2>
        <p className="wrap-break-word text-sm text-muted-foreground">Posting as <bdi className="font-semibold">{communityDisplayName(member)}</bdi>. Your display name is visible to signed-in Study Circle members.</p>
      </div>
      {onClose && <Button type="button" variant="ghost" size="icon-sm" aria-label="Close composer" disabled={state !== 'idle'} onClick={onClose}><X aria-hidden="true" /></Button>}
    </div>
    {member.role === 'teacher' && isPost && !edit && <details className="rounded-lg border border-border bg-muted px-3 py-2 text-sm text-foreground">
      <summary className="cursor-pointer font-medium"><Sparkles size={15} className="ms-1 me-2 inline" aria-hidden="true" />AI writing help</summary>
      <div className="flex flex-col items-start gap-3 py-2">
        <p className="text-muted-foreground">Get a starter idea for {values.subject}. Your draft isn&apos;t sent to AI.</p>
        <Button variant="outline" size="sm" type="button" disabled={generating || state !== 'idle'} onClick={() => void generateIdea()}>{generating ? 'Generating…' : 'Generate an idea'}</Button>
        {ideaError && <p role="alert" className="text-destructive">{ideaError}</p>}
        {idea && <div className="flex min-w-0 flex-col items-start gap-2 rounded-lg border border-border bg-background p-3 text-foreground">
          <strong className="wrap-break-word">{idea.title}</strong><p className="whitespace-pre-wrap wrap-break-word">{idea.body}</p>
          {!values.title.trim() && !values.body.trim() && <Button variant="secondary" size="sm" type="button" disabled={state !== 'idle'} onClick={() => resetEditor({ ...values, ...idea, document: undefined })}>Use as draft</Button>}
        </div>}
      </div>
    </details>}
    <fieldset disabled={state !== 'idle'} className="flex min-w-0 flex-col gap-4">
      {isPost && <>
        <label className="flex flex-col gap-1.5 text-sm font-medium">Title <input className={fieldStyle} placeholder="Give your discussion a title" required maxLength={140} value={values.title} onChange={event => change('title', event.target.value)} /></label>
        <div className="flex flex-wrap gap-3">
          <label className="flex min-w-28 flex-1 flex-col gap-1.5 text-sm font-medium">Post type <select className={fieldStyle} value={values.kind} onChange={event => change('kind', event.target.value as Draft['kind'])}>{postKinds.map(kind => <option key={kind}>{kind}</option>)}</select></label>
          <label className="flex min-w-28 flex-1 flex-col gap-1.5 text-sm font-medium">Subject <select className={fieldStyle} value={values.subject} onChange={event => change('subject', event.target.value as Draft['subject'])}>{subjects.map(subject => <option key={subject}>{subject}</option>)}</select></label>
        </div>
      </>}
      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm"><span className="font-medium">{label}</span><span id={`${formId}-characters`} className={values.body.length > 2500 ? 'text-destructive' : 'text-muted-foreground'}>{values.body.length.toLocaleString()} / 2,500 <span className="sr-only">characters</span></span></div>
        <CommunityEditor key={editorVersion} value={editorInitial} label={label} disabled={state !== 'idle'} description={`${formId}-characters`} onChange={(document, body) => { requestKey.current = null; setValues(draft => ({ ...draft, document, body })) }} />
      </div>
      <div className="flex flex-col gap-2">
        <input ref={upload} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={event => { if (event.target.files?.[0]) changeImage(event.target.files[0]); event.target.value = '' }} />
        {(file || existingImage) ? <div className="flex min-w-0 flex-col gap-2 rounded-xl border border-border p-3">
          <div className="flex items-center justify-between gap-2 text-sm font-medium"><span>Image attached</span><Button type="button" size="icon-sm" variant="ghost" aria-label="Remove image" onClick={() => changeImage(null)}><X aria-hidden="true" /></Button></div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {imgSource && <img alt={existingImage?.alt ?? 'Selected image preview'} src={imgSource} className="max-h-44 w-full rounded-lg bg-muted object-contain" />}
          {file && <label className="flex flex-col gap-1.5 text-sm font-medium">Image description <input className={fieldStyle} placeholder="Describe the diagram or study material" maxLength={160} value={alt} onChange={event => { requestKey.current = null; setAlt(event.target.value) }} /></label>}
          {existingImage && <p className="wrap-break-word text-sm text-muted-foreground">{existingImage.alt}</p>}
        </div> : <div className="flex flex-wrap items-center gap-2"><Button type="button" variant="outline" onClick={() => upload.current?.click()}><ImagePlus data-icon="inline-start" aria-hidden="true" /> Add image</Button><span className="text-sm text-muted-foreground">JPG, PNG or WebP · up to 2 MB</span></div>}
      </div>
    </fieldset>
    {wait && activeRetry && <p role="status" className="text-sm text-muted-foreground">You can post again at <time dateTime={activeRetry}>{timeFormat.format(new Date(activeRetry))}</time>. You can keep editing or save a draft.</p>}
    {notice && <p role="status" className="text-sm">{notice}</p>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
      <Button type="submit" disabled={wait || state !== 'idle' || values.body.length > 2500}><Send data-icon="inline-start" aria-hidden="true" />{state === 'submitting' ? 'Submitting…' : `Submit ${description.toLowerCase()}`}</Button>
      <Button type="button" variant="outline" disabled={state !== 'idle'} onClick={() => void save()}><LockKeyhole data-icon="inline-start" aria-hidden="true" /> Save draft</Button>
      {saved?.draft && <Button type="button" variant="ghost" disabled={state !== 'idle'} onClick={() => { if (saved.draft) { resetEditor(saved.draft); setNotice('Saved draft restored.') } }}>Restore draft</Button>}
    </div>
  </form>
}
