'use client'

import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import useSWR from 'swr'
import { Button } from '@/components/ui/button'
import { postKinds, subjects, type Draft, type Member, type Submission } from '@/lib/community/types'
import { communityRequest, RequestError } from './request'

const emptyDraft: Draft = { title: '', body: '', subject: subjects[0], kind: postKinds[0] }
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit' })
const fieldStyle = 'w-full rounded-lg border border-input bg-background px-3 py-2 text-base text-foreground focus-visible:outline-2 focus-visible:outline-ring'

export function Composer({ member, retryAt, target, edit, onSubmitted, onClose }: {
  member: Member; retryAt: string | null; target?: { id: string; depth: number }; edit?: Submission;
  onSubmitted: (retry: string) => void; onClose?: () => void;
}) {
  const formId = useId()
  const contextId = edit?.id ?? target?.id
  const isPost = edit ? edit.depth === 0 : !target
  const description = isPost ? 'Post' : (edit?.depth ?? ((target?.depth ?? 0) + 1)) === 2 ? 'Reply' : 'Comment'
  const [values, setValues] = useState<Draft>({ ...emptyDraft, title: edit?.title ?? '', body: edit?.body ?? '', subject: edit?.subject ?? subjects[0], kind: edit?.kind ?? postKinds[0] })
  const [state, setState] = useState<'idle' | 'submitting' | 'draft'>('idle')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [localRetry, setLocalRetry] = useState<string | null>(null)
  const [time, setTime] = useState(() => Date.now())
  const activeRetry = [localRetry, retryAt].filter((value): value is string => !!value).sort().at(-1)
  const wait = !!activeRetry && Date.parse(activeRetry) > time
  const requestKey = useRef<string | null>(null)
  const draftQuery = contextId ? `draft?id=${contextId}` : 'draft'
  const { data: saved, mutate: updateDraft } = useSWR([member.cacheKey, draftQuery], () => communityRequest<{ draft: Draft | null }>(member.role, draftQuery), { revalidateOnFocus: false, shouldRetryOnError: false })

  useEffect(() => {
    if (!wait) return
    const timer = window.setInterval(() => setTime(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [wait])

  function change<K extends keyof Draft>(key: K, value: Draft[K]) {
    requestKey.current = null
    setValues(previous => ({ ...previous, [key]: value }))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (state !== 'idle' || wait) return
    setState('submitting'); setError(''); setNotice('')
    requestKey.current ??= crypto.randomUUID()
    try {
      const result = await communityRequest<{ retryAt: string }>(member.role, 'submit', {
        requestId: requestKey.current, body: values.body, ...(isPost ? { title: values.title, kind: values.kind, subject: values.subject } : {}),
        ...(edit ? { edit: edit.id } : target ? { target: target.id } : {}),
      })
      requestKey.current = null
      void updateDraft({ draft: null }, { revalidate: false })
      setValues(emptyDraft)
      onSubmitted(result.retryAt)
    } catch (cause) {
      if (cause instanceof RequestError && cause.retryAt) { setLocalRetry(cause.retryAt); setTime(Date.now()) }
      setError(cause instanceof Error ? cause.message : 'Could not submit this item.')
    } finally { setState('idle') }
  }

  async function save() {
    setState('draft'); setError(''); setNotice('')
    try {
      await communityRequest(member.role, 'draft', { ...(contextId ? { id: contextId } : {}), draft: values })
      await updateDraft({ draft: values }, { revalidate: false })
      setNotice('Private draft saved for 24 hours. It has not been submitted.')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save your draft.') }
    finally { setState('idle') }
  }

  return <form onSubmit={submit} aria-labelledby={`${formId}-title`} className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
    <h2 id={`${formId}-title`} className="text-lg font-semibold">{edit ? 'Edit and resubmit' : isPost ? 'Start a study discussion' : `Write a ${description.toLowerCase()}`}</h2>
    <p id={`${formId}-rules`} className="text-sm leading-relaxed text-muted-foreground">Schoolwork only. Leave out personal stories, names or details that identify anyone, contact information, addresses, external links, bullying, and harmful material. Class examples and respectful discussion of curriculum topics are welcome.</p>
    {isPost && <>
      <label className="flex flex-col gap-1 text-sm font-medium">Title <input className={fieldStyle} required maxLength={140} value={values.title} onChange={event => change('title', event.target.value)} /></label>
      <div className="flex flex-wrap gap-3">
        <label className="flex min-w-36 flex-1 flex-col gap-1 text-sm font-medium">Post type <select className={fieldStyle} value={values.kind} onChange={event => change('kind', event.target.value as Draft['kind'])}>{postKinds.map(kind => <option key={kind}>{kind}</option>)}</select></label>
        <label className="flex min-w-36 flex-1 flex-col gap-1 text-sm font-medium">Subject <select className={fieldStyle} value={values.subject} onChange={event => change('subject', event.target.value as Draft['subject'])}>{subjects.map(subject => <option key={subject}>{subject}</option>)}</select></label>
      </div>
    </>}
    <label className="flex flex-col gap-1 text-sm font-medium">{isPost ? 'Your question or idea' : description} <textarea dir="auto" className={fieldStyle} rows={4} required maxLength={2500} value={values.body} onChange={event => change('body', event.target.value)} aria-describedby={`${formId}-rules`} /></label>
    {wait && activeRetry && <p role="status" className="text-sm text-muted-foreground">Next submission at <time dateTime={activeRetry}>{timeFormat.format(new Date(activeRetry))}</time>. You can keep editing or save a draft.</p>}
    {notice && <p role="status" className="text-sm">{notice}</p>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <div className="flex flex-wrap items-center gap-2">
      <Button type="submit" disabled={wait || state !== 'idle'}>{state === 'submitting' ? 'Submitting…' : 'Submit for review'}</Button>
      <Button type="button" variant="outline" disabled={state !== 'idle'} onClick={() => void save()}>Save draft</Button>
      {saved?.draft && <Button type="button" variant="ghost" disabled={state !== 'idle'} onClick={() => { if (saved.draft) { requestKey.current = null; setValues(saved.draft); setNotice('Saved draft restored.') } }}>Restore draft</Button>}
      {onClose && <Button type="button" variant="ghost" onClick={onClose}>Close</Button>}
    </div>
  </form>
}
