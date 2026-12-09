'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { FileUp, LoaderCircle, ShieldCheck } from 'lucide-react'

type Props = { onComplete?: () => void }
type FileStatus = 'uploading' | 'extracting' | 'ready' | 'failed'
type FileProgress = { name: string; status: FileStatus; detail?: string }

const MAX_FILES_PER_BATCH = 12
const sharedFields = ['board', 'class_level', 'subject', 'medium', 'academic_session'] as const
const statusLabels: Record<FileStatus, string> = {
  uploading: 'Uploading',
  extracting: 'Extracting text',
  ready: 'Ready',
  failed: 'Needs attention',
}

function chapterTitle(typedTitle: string, fileName: string, isBatch: boolean) {
  const stem = fileName.replace(/\.[^.]+$/, '').trim() || 'Untitled document'
  if (!typedTitle) return stem.slice(0, 160)
  return (isBatch ? `${typedTitle} · ${stem}` : typedTitle).slice(0, 160)
}

export function TextbookUpload({ onComplete }: Props) {
  const router = useRouter()
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<FileProgress[]>([])
  const [message, setMessage] = useState('')
  const [error, setError] = useState(false)

  function updateFile(index: number, update: Partial<FileProgress>) {
    setProgress(current => current.map((item, itemIndex) => itemIndex === index ? { ...item, ...update } : item))
  }

  async function addFile(shared: FormData, file: File, title: string, index: number) {
    let savedToLibrary = false
    try {
      updateFile(index, { status: 'uploading' })
      const body = new FormData()
      body.set('file', file)
      body.set('title', title)
      for (const field of sharedFields) body.set(field, String(shared.get(field) ?? ''))
      const uploadResponse = await fetch('/api/textbooks', { method: 'POST', body })
      const uploaded = await uploadResponse.json()
      if (!uploadResponse.ok) throw new Error(uploaded.error || 'Upload failed. Try again.')
      savedToLibrary = true

      updateFile(index, { status: 'extracting' })
      const parseResponse = await fetch(`/api/textbooks/${uploaded.textbook.id}/parse`, { method: 'POST' })
      const parsed = await parseResponse.json()
      if (!parseResponse.ok) throw new Error(parsed.error || 'Extraction could not finish.')
      const truncated = parsed.truncated ? `, first ${parsed.limit} of ${parsed.pageCount} file pages` : ''
      updateFile(index, { status: 'ready', detail: `${parsed.parsedPages} readable pages${truncated}` })
      return true
    } catch (reason) {
      const detail = reason instanceof Error ? reason.message : 'Upload failed. Try again.'
      updateFile(index, { status: 'failed', detail: savedToLibrary ? `Saved to your library, but extraction did not finish: ${detail}` : detail })
      return false
    }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const files = Array.from(fileRef.current?.files ?? [])
    if (!files.length) {
      setError(true)
      setMessage('Choose one or more PDFs or page images to continue.')
      return
    }
    if (files.length > MAX_FILES_PER_BATCH) {
      setError(true)
      setMessage(`Add up to ${MAX_FILES_PER_BATCH} files at a time.`)
      return
    }

    const shared = new FormData(form)
    const typedTitle = String(shared.get('title') ?? '').trim()
    const isBatch = files.length > 1
    setBusy(true)
    setError(false)
    setMessage('')
    setProgress(files.map(file => ({ name: file.name, status: 'uploading' })))

    try {
      let addedCount = 0
      for (const [index, file] of files.entries()) {
        if (await addFile(shared, file, chapterTitle(typedTitle, file.name, isBatch), index)) addedCount += 1
      }
      const failedCount = files.length - addedCount
      setError(failedCount > 0)
      setMessage(failedCount
        ? `${addedCount} of ${files.length} added and extracted. ${failedCount} need attention. Retry them from the list below or upload again.`
        : `${addedCount} ${addedCount === 1 ? 'document' : 'documents'} added and extracted. ${addedCount === 1 ? 'It is' : 'They are'} ready to use as question sources.`)
      if (addedCount) onComplete?.()
      if (!failedCount) form.reset()
    } finally {
      router.refresh()
      setBusy(false)
    }
  }

  return <form className="upload-card" onSubmit={submit}>
    <div className="upload-form-heading"><span className="upload-symbol"><FileUp size={18} /></span><div><h3>Add source documents</h3><p>PDF, JPG or PNG · up to 25 MB each · select several chapters at once</p></div></div>
    <div className="upload-fields">
      <label className="form-field upload-wide">Document title <span className="student-edit-hint">Optional</span><input name="title" placeholder="e.g. Mathematics, Chapter 4 · Uses the filename if left blank" maxLength={160} /></label>
      <label className="form-field">Board<select name="board" defaultValue="CBSE"><option>CBSE</option><option>ICSE</option><option>WBBSE</option><option>WBCHSE</option><option>Maharashtra Board</option><option>Other</option></select></label>
      <label className="form-field">Class<select name="class_level" defaultValue="8">{Array.from({ length: 12 }, (_, index) => <option key={index + 1} value={index + 1}>Class {index + 1}</option>)}</select></label>
      <label className="form-field">Subject<input name="subject" placeholder="Mathematics" maxLength={80} required /></label>
      <label className="form-field">Medium<select name="medium" defaultValue="English"><option>English</option><option>Hindi</option><option>Bengali</option><option>Other</option></select></label>
      <label className="form-field upload-wide">Academic session<input name="academic_session" placeholder="2026–27" maxLength={40} /></label>
    </div>
    <label className="file-drop" htmlFor="source-file"><FileUp size={18} /><span><strong>Choose one or more documents</strong><small>PDF, JPEG or PNG · up to {MAX_FILES_PER_BATCH} at a time</small></span><input ref={fileRef} id="source-file" name="file" type="file" accept="application/pdf,image/jpeg,image/png" multiple required /></label>
    {progress.length > 0 && <ol className="upload-progress" aria-label="Upload progress">{progress.map((item, index) => <li key={`${item.name}-${index}`} className={`upload-progress-item upload-progress-${item.status}`}><span className="upload-progress-name">{item.name}</span><span className="upload-progress-status">{statusLabels[item.status]}{item.detail ? ` · ${item.detail}` : ''}</span></li>)}</ol>}
    <div className="upload-assurance"><ShieldCheck size={15} /><span>Private to your school. Stored in an access-controlled bucket.</span></div>
    {message && <p className={error ? 'upload-message error' : 'upload-message'} role={error ? 'alert' : 'status'}>{message}</p>}
    <button className="primary-button upload-submit" type="submit" disabled={busy}>{busy && <LoaderCircle size={15} className="spin" />}{busy ? 'Uploading and extracting…' : 'Add to library'}</button>
  </form>
}
