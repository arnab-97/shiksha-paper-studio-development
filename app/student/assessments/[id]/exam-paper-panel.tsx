'use client'

import { useEffect, useState } from 'react'
import useSWR from 'swr'
import { ChevronLeft, ChevronRight, FileText, Upload } from 'lucide-react'
import { ANSWER_SHEET_MAX_FILE_BYTES, ANSWER_SHEET_MAX_FILES, ANSWER_SHEET_MAX_TOTAL_BYTES, isAnswerSheetType } from '@/lib/answer-sheet'

export type SavedSheet = { id: string; fileName: string; size: number }

async function fetchPage(url: string) {
  const response = await fetch(url)
  if (!response.ok) {
    const result = await response.json().catch(() => null)
    throw new Error(result?.error || 'The PDF page could not be displayed.')
  }
  return { blob: await response.blob(), count: Number(response.headers.get('X-Paper-Page-Count')) }
}

function PdfViewer({ assessmentId }: { assessmentId: string }) {
  const [page, setPage] = useState(1)
  const [zoomed, setZoomed] = useState(false)
  const [rendered, setRendered] = useState<{ blob: Blob; url: string }>()
  const { data, error, isLoading, mutate } = useSWR(`/api/student/assessments/${assessmentId}/paper-page?page=${page}`, fetchPage, { revalidateOnFocus: false, revalidateOnReconnect: false, shouldRetryOnError: false, keepPreviousData: true })

  useEffect(() => {
    if (!data?.blob) return
    const url = URL.createObjectURL(data.blob)
    setRendered({ url, blob: data.blob })
    return () => URL.revokeObjectURL(url)
  }, [data?.blob])

  return <div className="flex flex-col gap-3">
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="PDF page controls">
      <button className="secondary-button" type="button" aria-label="Previous PDF page" disabled={page === 1 || isLoading} onClick={() => setPage(value => value - 1)}><ChevronLeft size={16} aria-hidden="true" /></button>
      <span className="text-sm tabular-nums" role="status">Page {page}{data?.count ? ` of ${data.count}` : ''}</span>
      <button className="secondary-button" type="button" aria-label="Next PDF page" disabled={!data?.count || page >= data.count || isLoading} onClick={() => setPage(value => value + 1)}><ChevronRight size={16} aria-hidden="true" /></button>
      <button className="secondary-button" type="button" aria-pressed={zoomed} onClick={() => setZoomed(value => !value)}>{zoomed ? 'Fit page' : 'Zoom in'}</button>
    </div>
    {error ? <div className="flex flex-wrap items-center gap-2"><p className="form-error" role="alert">{error.message}</p><button className="secondary-button" type="button" onClick={() => void mutate()}>Try again</button></div>
      : isLoading || !rendered || rendered.blob !== data?.blob ? <p role="status">Loading PDF page…</p>
        : <div className="overflow-auto rounded-md border border-border bg-muted" tabIndex={0} role="region" aria-label={`Scrollable PDF page ${page}`}>
          <img src={rendered.url} alt={`Original exam PDF, page ${page}. A text version is available under Online questions.`} className={zoomed ? 'block w-full min-w-200 max-w-none' : 'block h-auto w-full'} />
        </div>}
  </div>
}

export function ExamPaperPanel({ assessmentId, hasPdf, files, setFiles, busy, setBusy, disabled }: {
  assessmentId: string; hasPdf: boolean; files: SavedSheet[]; setFiles: (files: SavedSheet[]) => void
  busy: boolean; setBusy: (busy: boolean) => void; disabled: boolean
}) {
  const [open, setOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  async function upload(selected: File[]) {
    if (busy || disabled || !selected.length) return
    setNotice('')
    setError('')
    if (selected.some(file => file.size < 8 || file.size > ANSWER_SHEET_MAX_FILE_BYTES || !isAnswerSheetType(file.type))) {
      setError('Choose PDF, JPG, or PNG files up to 4 MB each.')
      return
    }
    if (selected.length + files.length > ANSWER_SHEET_MAX_FILES || [...selected, ...files].reduce((sum, file) => sum + file.size, 0) > ANSWER_SHEET_MAX_TOTAL_BYTES) {
      setError('Attach up to 8 files, totaling no more than 20 MB.')
      return
    }
    setBusy(true)
    try {
      for (const file of selected) {
        const body = new FormData()
        body.set('file', file)
        const response = await fetch(`/api/student/assessments/${assessmentId}/answer-sheet`, { method: 'POST', body })
        const result = await response.json().catch(() => ({}))
        if (!response.ok || !Array.isArray(result.answerSheetFiles)) throw new Error(result.error || 'The file could not be attached. Check your connection and try again.')
        setFiles(result.answerSheetFiles)
      }
      setNotice(`${selected.length} ${selected.length === 1 ? 'file' : 'files'} saved to your attempt. Submit the assessment when ready.`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The upload could not be confirmed.')
    } finally {
      setBusy(false)
    }
  }

  return <section className="quiz-question flex scroll-mt-24 flex-col gap-4 print:hidden" id="exam-paper" aria-labelledby="exam-paper-heading">
    <div className="flex flex-col gap-1"><h2 id="exam-paper-heading" className="flex items-center gap-2"><FileText size={18} aria-hidden="true" /> Question paper</h2><p className="text-sm text-muted-foreground">Read the paper here, then attach your handwritten work below or answer the online questions.</p></div>
    {hasPdf ? <><button className="secondary-button self-start" type="button" aria-controls="assessment-pdf" aria-expanded={open} onClick={() => setOpen(value => !value)}>{open ? 'Hide PDF' : 'View question paper PDF'}</button><div id="assessment-pdf" hidden={!open}>{open && <PdfViewer assessmentId={assessmentId} />}</div></>
      : <p className="text-sm text-muted-foreground">No original PDF was attached. <a href="#online-questions" className="underline underline-offset-4">Read the online questions</a>.</p>}
    <div className="flex flex-col gap-2 border-t border-border pt-4">
      <h3 className="font-semibold">Upload your answer sheet</h3>
      <label className="answer-upload-control"><span className="flex items-center gap-2"><Upload size={16} aria-hidden="true" />{busy ? 'Uploading answer sheet…' : files.length >= ANSWER_SHEET_MAX_FILES ? 'File limit reached' : 'Choose answer-sheet files'}</span><small>PDF, JPG or PNG · Up to 4 MB each · 8 files and 20 MB total</small><input type="file" accept="application/pdf,image/jpeg,image/png" multiple disabled={disabled || busy || files.length >= ANSWER_SHEET_MAX_FILES} onChange={event => { const selected = Array.from(event.currentTarget.files ?? []); event.currentTarget.value = ''; void upload(selected) }} /></label>
      {files.length > 0 && <ul className="uploaded-answer-files" aria-label="Saved answer-sheet files">{files.map(file => <li className="break-all" key={file.id}><FileText size={14} aria-hidden="true" />{file.fileName}</li>)}</ul>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="inline-success" role="status">{notice}</p>}
    </div>
  </section>
}
