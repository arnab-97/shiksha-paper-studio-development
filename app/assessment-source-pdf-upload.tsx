'use client'

import { FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Check, FileUp, LoaderCircle } from 'lucide-react'

export function AssessmentSourcePdfUpload({ assessmentId, hasPdf, allowUpload }: { assessmentId: string; hasPdf: boolean; allowUpload: boolean }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [fileName, setFileName] = useState('')

  async function attach(body: FormData, form?: HTMLFormElement) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const response = await fetch(`/api/assessments/${assessmentId}/source-pdf`, { method: 'POST', body })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error ?? 'The question PDF could not be uploaded.')
      setFileName('')
      form?.reset()
      router.refresh()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The question PDF could not be uploaded.')
    } finally {
      setBusy(false)
    }
  }

  function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void attach(new FormData(event.currentTarget), event.currentTarget)
  }

  function shareImported() {
    if (!window.confirm('Students will see every page of the original PDF. Confirm that it does not contain answer keys or private information.')) return
    const body = new FormData()
    body.set('source', 'imported')
    void attach(body)
  }

  return <form className="assessment-source-pdf" onSubmit={upload}>
    <div className="assessment-source-pdf-copy"><span className="source-pdf-icon"><FileUp size={15} /></span><span><strong>{hasPdf ? 'Original question PDF attached' : 'Attach original question PDF'}</strong><small>Students can read the attached PDF within the assessment. Only attach a student-facing copy without an answer key.</small></span></div>
    {allowUpload && <><label className="source-pdf-file"><span>{fileName || 'Choose a PDF'}</span><input name="file" type="file" accept="application/pdf,.pdf" required disabled={busy} onChange={event => setFileName(event.currentTarget.files?.[0]?.name ?? '')} /></label>
    <button className="secondary-button source-pdf-upload-button" type="submit" disabled={busy || !fileName}>{busy ? <LoaderCircle size={14} className="spin" /> : hasPdf ? <Check size={14} /> : <FileUp size={14} />}{busy ? 'Uploading…' : hasPdf ? 'Replace PDF' : 'Upload PDF'}</button>{!hasPdf && <button className="secondary-button source-pdf-upload-button" type="button" disabled={busy} onClick={shareImported}>Use imported PDF</button>}</>}
    {error && <p className="form-error" role="alert">{error}</p>}
  </form>
}
