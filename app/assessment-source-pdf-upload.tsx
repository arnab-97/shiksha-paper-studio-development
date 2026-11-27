'use client'

import { FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Check, FileUp, LoaderCircle } from 'lucide-react'

export function AssessmentSourcePdfUpload({ assessmentId, hasPdf, allowUpload }: { assessmentId: string; hasPdf: boolean; allowUpload: boolean }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [fileName, setFileName] = useState('')

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const response = await fetch(`/api/assessments/${assessmentId}/source-pdf`, { method: 'POST', body: new FormData(form) })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error ?? 'The question PDF could not be uploaded.')
      setFileName('')
      form.reset()
      router.refresh()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The question PDF could not be uploaded.')
    } finally {
      setBusy(false)
    }
  }

  return <form className="assessment-source-pdf" onSubmit={upload}>
    <div className="assessment-source-pdf-copy"><span className="source-pdf-icon"><FileUp size={15} /></span><span><strong>{hasPdf ? 'Original question PDF attached' : 'Attach original question PDF'}</strong><small>Students can open the teacher-uploaded paper during their assessment. PDF · up to 25 MB</small></span></div>
    {allowUpload && <><label className="source-pdf-file"><span>{fileName || 'Choose a PDF'}</span><input name="file" type="file" accept="application/pdf,.pdf" required disabled={busy} onChange={event => setFileName(event.currentTarget.files?.[0]?.name ?? '')} /></label>
    <button className="secondary-button source-pdf-upload-button" type="submit" disabled={busy || !fileName}>{busy ? <LoaderCircle size={14} className="spin" /> : hasPdf ? <Check size={14} /> : <FileUp size={14} />}{busy ? 'Uploading…' : hasPdf ? 'Replace PDF' : 'Upload PDF'}</button></>}
    {error && <p className="form-error" role="alert">{error}</p>}
  </form>
}
