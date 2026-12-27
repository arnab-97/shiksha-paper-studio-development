'use client'

import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { ImagePlus, LockKeyhole, Send, Sparkles, X } from 'lucide-react'
import useSWR from 'swr'
import { cn } from '@/lib/utils'
import { communityDisplayName, communityImageLimit, postKinds, subjects, type Draft, type Member, type OnSubmitted, type Submission, type SubmissionResult } from '@/lib/community/types'
import type { StoryDocument } from '@/lib/storybook-schema'
import { communityRequest, RequestError } from './request'
import { CommunityEditor } from './rich-editor'
import { imagePath } from './content'
import { MemberAvatar } from './avatar'

const emptyDraft: Draft = { title: '', body: '', subject: subjects[0], kind: postKinds[0] }
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit' })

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
  return <form onSubmit={submit} aria-labelledby={`${formId}-title`} className="sc-card sc-composer">
    <div className="sc-composer-head">
      <div style={{ minWidth: 0 }}>
        <h2 id={`${formId}-title`} className="sc-composer-title">{edit ? 'Edit draft' : isPost ? 'Start a study discussion' : `Write a ${description.toLowerCase()}`}</h2>
        <p className="sc-byline">
          <MemberAvatar member={member} size="sm" />
          <span>Posting as <bdi>{communityDisplayName(member)}</bdi></span>
          <span className="sc-role">{member.role === 'teacher' ? 'Teacher' : 'Student'}</span>
        </p>
        <p className="sc-muted" style={{ marginTop: 6 }}>{member.role === 'teacher' ? 'Signed-in members see your Study Circle display name, not your login.' : 'Students on your school roster see your name. Other members see your Study Circle alias.'}</p>
      </div>
      {onClose && <button type="button" className="sc-icon-btn" aria-label="Close composer" disabled={state !== 'idle'} onClick={onClose}><X size={18} aria-hidden="true" /></button>}
    </div>
    {member.role === 'teacher' && isPost && !edit && <details className="sc-details">
      <summary><Sparkles size={15} aria-hidden="true" /> AI writing help</summary>
      <div className="sc-details-body">
        <p className="sc-muted">Get a starter idea for {values.subject}. Your draft isn&apos;t sent to AI.</p>
        <button className="sc-btn sc-btn-outline sc-btn-sm" type="button" disabled={generating || state !== 'idle'} onClick={() => void generateIdea()}>{generating ? 'Generating…' : 'Generate an idea'}</button>
        {ideaError && <p role="alert" className="sc-error">{ideaError}</p>}
        {idea && <div className="sc-idea">
          <strong>{idea.title}</strong>
          <p>{idea.body}</p>
          {!values.title.trim() && !values.body.trim() && <button className="sc-btn sc-btn-primary sc-btn-sm" type="button" disabled={state !== 'idle'} onClick={() => resetEditor({ ...values, ...idea, document: undefined })}>Use as draft</button>}
        </div>}
      </div>
    </details>}
    <fieldset disabled={state !== 'idle'} className="sc-fields">
      {isPost && <>
        <label className="sc-field">Title
          <input className="sc-input" placeholder="Give your discussion a title" required maxLength={140} value={values.title} onChange={event => change('title', event.target.value)} />
        </label>
        <div className="sc-row">
          <label className="sc-field">Post type
            <select className="sc-select" value={values.kind} onChange={event => change('kind', event.target.value as Draft['kind'])}>{postKinds.map(kind => <option key={kind}>{kind}</option>)}</select>
          </label>
          <label className="sc-field">Subject
            <select className="sc-select" value={values.subject} onChange={event => change('subject', event.target.value as Draft['subject'])}>{subjects.map(subject => <option key={subject}>{subject}</option>)}</select>
          </label>
        </div>
      </>}
      <div className="sc-field">
        <div className="sc-label-row">
          <span>{label}</span>
          <span id={`${formId}-characters`} className={cn('sc-count', values.body.length > 2500 && 'sc-count-over')}>{values.body.length.toLocaleString()} / 2,500 <span className="sr-only">characters</span></span>
        </div>
        <CommunityEditor key={editorVersion} value={editorInitial} label={label} disabled={state !== 'idle'} description={`${formId}-characters`} onChange={(document, body) => { requestKey.current = null; setValues(draft => ({ ...draft, document, body })) }} />
      </div>
      <div className="sc-field">
        <input ref={upload} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={event => { if (event.target.files?.[0]) changeImage(event.target.files[0]); event.target.value = '' }} />
        {(file || existingImage) ? <div className="sc-attachment">
          <div className="sc-attachment-head"><span>Image attached</span><button type="button" className="sc-icon-btn" aria-label="Remove image" onClick={() => changeImage(null)}><X size={16} aria-hidden="true" /></button></div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {imgSource && <img alt={existingImage?.alt ?? 'Selected image preview'} src={imgSource} />}
          {file && <label className="sc-field">Image description
            <input className="sc-input" placeholder="Describe the diagram or study material" maxLength={160} value={alt} onChange={event => { requestKey.current = null; setAlt(event.target.value) }} />
          </label>}
          {existingImage && <p className="sc-muted">{existingImage.alt}</p>}
        </div> : <div className="sc-attach">
          <button type="button" className="sc-btn sc-btn-outline" onClick={() => upload.current?.click()}><ImagePlus size={16} aria-hidden="true" /> Add image</button>
          <span className="sc-attach-hint">JPG, PNG or WebP · up to 2 MB</span>
        </div>}
      </div>
    </fieldset>
    {wait && activeRetry && <p role="status" className="sc-muted">You can post again at <time dateTime={activeRetry}>{timeFormat.format(new Date(activeRetry))}</time>. You can keep editing or save a draft.</p>}
    {notice && <p role="status" className="sc-note">{notice}</p>}
    {error && <p role="alert" className="sc-error">{error}</p>}
    <div className="sc-actions">
      <button type="submit" className="sc-btn sc-btn-primary" disabled={wait || state !== 'idle' || values.body.length > 2500}>
        <Send size={16} aria-hidden="true" />{state === 'submitting' ? 'Submitting…' : `Submit ${description.toLowerCase()}`}
      </button>
      <button type="button" className="sc-btn sc-btn-outline" disabled={state !== 'idle'} onClick={() => void save()}>
        <LockKeyhole size={16} aria-hidden="true" /> Save draft
      </button>
      {saved?.draft && <button type="button" className="sc-btn sc-btn-ghost" disabled={state !== 'idle'} onClick={() => { if (saved.draft) { resetEditor(saved.draft); setNotice('Saved draft restored.') } }}>Restore draft</button>}
    </div>
  </form>
}
