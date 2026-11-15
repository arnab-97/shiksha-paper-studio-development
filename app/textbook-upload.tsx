'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { FileUp, LoaderCircle, ShieldCheck } from 'lucide-react'

type Props = { onComplete?: () => void }

export function TextbookUpload({ onComplete }: Props) {
  const router = useRouter()
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState(false)

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const file = fileRef.current?.files?.[0]
    if (!file) {
      setError(true)
      setMessage('Choose a PDF or page image to continue.')
      return
    }
    setBusy(true)
    setError(false)
    setMessage('')
    const body = new FormData(form)
    let savedToLibrary = false
    try {
      const response = await fetch('/api/textbooks', { method: 'POST', body })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Upload failed. Try again.')
      savedToLibrary = true
      const parseResponse = await fetch(`/api/textbooks/${result.textbook.id}/parse`, { method: 'POST' })
      const parseResult = await parseResponse.json()
      if (!parseResponse.ok) throw new Error(parseResult.error || 'The document was saved, but extraction could not finish.')
      setMessage(`${parseResult.parsedPages} readable pages extracted and ready for question generation.${parseResult.truncated ? ` First ${parseResult.limit} of ${parseResult.pageCount} file pages were processed.` : ''}`)
      form.reset()
      onComplete?.()
    } catch (reason) {
      setError(true)
      const detail = reason instanceof Error ? reason.message : 'Upload failed. Try again.'
      setMessage(savedToLibrary ? `Saved to your library, but extraction did not finish: ${detail}` : detail)
    } finally {
      router.refresh()
      setBusy(false)
    }
  }

  return <form className="upload-card" onSubmit={submit}>
    <div className="upload-form-heading"><span className="upload-symbol"><FileUp size={18} /></span><div><h3>Add a source document</h3><p>PDF, JPG or PNG · up to 25 MB</p></div></div>
    <div className="upload-fields">
      <label className="form-field upload-wide">Document title<input name="title" placeholder="e.g. Mathematics, Chapter 4" maxLength={160} required /></label>
      <label className="form-field">Board<select name="board" defaultValue="CBSE"><option>CBSE</option><option>ICSE</option><option>WBBSE</option><option>WBCHSE</option><option>Maharashtra Board</option><option>Other</option></select></label>
      <label className="form-field">Class<select name="class_level" defaultValue="8">{Array.from({ length: 12 }, (_, index) => <option key={index + 1} value={index + 1}>Class {index + 1}</option>)}</select></label>
      <label className="form-field">Subject<input name="subject" placeholder="Mathematics" maxLength={80} required /></label>
      <label className="form-field">Medium<select name="medium" defaultValue="English"><option>English</option><option>Hindi</option><option>Bengali</option><option>Other</option></select></label>
      <label className="form-field upload-wide">Academic session<input name="academic_session" placeholder="2026–27" maxLength={40} /></label>
    </div>
    <label className="file-drop" htmlFor="source-file"><FileUp size={18} /><span><strong>Choose a document</strong><small>PDF, JPEG or PNG</small></span><input ref={fileRef} id="source-file" name="file" type="file" accept="application/pdf,image/jpeg,image/png" required /></label>
    <div className="upload-assurance"><ShieldCheck size={15} /><span>Private to your school. Stored in an access-controlled bucket.</span></div>
    {message && <p className={error ? 'upload-message error' : 'upload-message'} role={error ? 'alert' : 'status'}>{message}</p>}
    <button className="primary-button upload-submit" type="submit" disabled={busy}>{busy && <LoaderCircle size={15} className="spin" />}{busy ? 'Uploading securely…' : 'Add to library'}</button>
  </form>
}
