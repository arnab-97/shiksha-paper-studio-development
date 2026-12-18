'use client'

import { useActionState } from 'react'
import { Bookmark, Flag } from 'lucide-react'
import { updateBookmark } from './actions'

export function BookmarkButton({ workId, initiallySaved }: { workId: string; initiallySaved: boolean }) {
  const [state, action, pending] = useActionState(updateBookmark, { message: '' })
  const saved = state.saved ?? initiallySaved
  return (
    <form action={action} className="sl-detail-bookmark">
      <input type="hidden" name="book" value={workId} />
      <input type="hidden" name="intent" value={saved ? 'remove' : 'save'} />
      <button type="submit" className="portal-button portal-button-secondary" disabled={pending}>
        <Bookmark size={18} fill={saved ? 'currentColor' : 'none'} aria-hidden="true" />
        {pending ? 'Updating My Shelf…' : saved ? 'Remove from My Shelf' : 'Save to My Shelf'}
      </button>
      <span role="status" className="sl-action-status">{state.message}</span>
    </form>
  )
}

export function ReportBook({ workId, title }: { workId: string; title: string }) {
  const template = `Library title: ${title}\nBook ID: ${workId}\nIssue: `
  return (
    <details className="sl-report">
      <summary><Flag size={16} aria-hidden="true" /> Report a problem</summary>
      <p>Copy this note, describe the problem, and send it to your teacher through your usual school channel. No report is sent from this page.</p>
      <label className="sl-field" htmlFor="library-report-note">Note for your teacher</label>
      <textarea id="library-report-note" rows={4} defaultValue={template} />
    </details>
  )
}
