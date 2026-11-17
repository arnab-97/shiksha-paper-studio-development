'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { LoaderCircle, ScanText } from 'lucide-react'

export function ParseTextbookButton({ textbookId, status }: { textbookId: string; status: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function parse() {
    setBusy(true)
    setError('')
    try {
      const response = await fetch(`/api/textbooks/${textbookId}/parse`, { method: 'POST' })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not extract pages.')
      router.refresh()
      const note = result.truncated ? ` Only the first ${result.limit} of ${result.pageCount} pages were processed.` : ''
      setError(`${result.parsedPages} pages are ready for paper generation.${note}`)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not extract pages.')
    } finally {
      setBusy(false)
    }
  }

  return <div className="parse-action"><button className="secondary-button parse-button" onClick={parse} disabled={busy}>{busy ? <LoaderCircle size={14} className="spin" /> : <ScanText size={14} />}{busy ? 'Extracting…' : status === 'failed' ? 'Retry extraction' : 'Extract pages'}</button>{error && <span className="parse-message" role="status">{error}</span>}</div>
}
