'use client'

import { useEffect, useState } from 'react'
import useSWR from 'swr'
import { Check, Flag, RefreshCw, Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils'
import { feedback, type Listing, type Member, type Submission } from '@/lib/community/types'
import { communityRequest } from './request'

type Status = Submission['status']
export type ReviewState = { status: Status; reason?: string | null }

const steps = [
  { label: 'Checking for abusive language', active: 'Scanning for abusive or offensive words…' },
  { label: 'Checking for harmful content', active: 'Reviewing for harmful or unsafe content…' },
  { label: 'Checking for spam or unnecessary content', active: 'Checking that it is relevant to studying…' },
  { label: 'Finalizing decision', active: 'Confirming the final decision…' },
] as const

const reasonStep: Record<string, number> = {
  abusive: 0, bullying: 0,
  unsafe: 1, safety: 1,
  spam: 2, off_topic: 2, privacy: 2, link: 2, privacy_uncertain: 2,
  uncertain: 3, ai_unavailable: 3, clarity: 3,
}

const reasonDetail: Record<string, string> = {
  abusive: 'Abusive or offensive language was found.',
  bullying: 'Unkind or bullying language was found.',
  unsafe: 'Harmful or unsafe content was found.',
  safety: 'Harmful or unsafe content was found.',
  spam: 'It may be spam or unrelated to studying.',
  off_topic: 'It may be unrelated to studying.',
  privacy: 'It may include personal details.',
  link: 'It includes a link that needs a teacher check.',
  privacy_uncertain: 'It may include personal details.',
  uncertain: 'The AI could not confidently understand this submission.',
  ai_unavailable: 'The AI check could not finish, so nothing was published.',
  clarity: 'It needs a clearer study question or idea.',
}

function stateFor(index: number, state: ReviewState, activeStep: number) {
  if (state.status === 'published') return 'done' as const
  if (state.status === 'checking') return index < activeStep ? 'done' as const : index === activeStep ? 'active' as const : 'pending' as const
  const flagged = reasonStep[state.reason ?? ''] ?? 3
  if (index < flagged) return 'done' as const
  if (index === flagged) return 'flagged' as const
  return 'skipped' as const
}

function outcome(state: ReviewState) {
  if (state.status === 'published') return { tone: 'sc-result-published', title: 'Approved and published', detail: 'Your post is now live in Study Circle.' }
  if (state.status === 'review') return { tone: 'sc-result-review', title: 'Sent to teacher review', detail: reasonDetail[state.reason ?? ''] ?? 'A teacher will check it before it appears.' }
  if (state.status === 'changes') return { tone: 'sc-result-changes', title: 'Needs changes', detail: feedback[state.reason ?? ''] ?? 'You can edit and resubmit this item.' }
  if (state.status === 'removed') return { tone: 'sc-result-changes', title: 'Removed', detail: feedback[state.reason ?? 'removed'] ?? 'This item was taken out of Study Circle.' }
  return null
}

export function ReviewChecklist({ state, compact = false, slow = false, onRefresh, refreshing = false }: {
  state: ReviewState; compact?: boolean; slow?: boolean; onRefresh?: () => void; refreshing?: boolean
}) {
  const [activeStep, setActiveStep] = useState(0)
  const checking = state.status === 'checking'

  useEffect(() => {
    if (!checking) return
    setActiveStep(0)
    const timer = window.setInterval(() => setActiveStep(step => Math.min(step + 1, steps.length - 1)), 1100)
    return () => window.clearInterval(timer)
  }, [checking])

  const result = outcome(state)
  const flaggedIndex = reasonStep[state.reason ?? ''] ?? 3
  return <div className={cn('sc-checklist', compact && 'sc-checklist-compact')}>
    <h3 className="sc-checklist-title">
      {checking ? <Sparkles size={18} aria-hidden="true" /> : result?.tone === 'sc-result-published' ? <Check size={18} aria-hidden="true" /> : <Flag size={18} aria-hidden="true" />}
      {checking ? 'AI is checking your submission' : result?.title}
    </h3>
    <ol className="sc-checklist-list" aria-label="AI review steps">
      {steps.map((step, index) => {
        const stepState = stateFor(index, state, activeStep)
        const detail = stepState === 'active' ? step.active
          : stepState === 'flagged' && index === flaggedIndex ? reasonDetail[state.reason ?? ''] ?? steps[3].active
            : undefined
        return <li key={step.label} className="sc-check-row" data-state={stepState}>
          <span className="sc-check" data-state={stepState} aria-hidden="true">
            {stepState === 'done' ? <Check size={15} strokeWidth={3} /> : stepState === 'flagged' ? <Flag size={13} strokeWidth={2.5} /> : null}
          </span>
          <span className="sc-check-label">
            {step.label}
            <span className="sr-only">: {stepState === 'done' ? 'passed' : stepState === 'active' ? 'checking' : stepState === 'flagged' ? 'flagged' : stepState === 'skipped' ? 'not needed' : 'waiting'}</span>
            {detail && <span className="sc-check-detail">{detail}</span>}
          </span>
        </li>
      })}
    </ol>
    {checking
      ? <div className="sc-result" role="status">
        <span>{slow ? 'Still checking with AI…' : 'Checking your submission with AI…'}</span>
        {slow && onRefresh && <button type="button" className="sc-btn sc-btn-outline sc-btn-sm" disabled={refreshing} onClick={onRefresh}><RefreshCw size={14} aria-hidden="true" />{refreshing ? 'Refreshing…' : 'Refresh status'}</button>}
      </div>
      : result && <div className={cn('sc-result', result.tone)} role="status">
        <span>{result.detail}</span>
        {onRefresh && <button type="button" className="sc-btn sc-btn-ghost sc-btn-sm" disabled={refreshing} onClick={onRefresh}><RefreshCw size={14} aria-hidden="true" />{refreshing ? 'Refreshing…' : 'Refresh'}</button>}
      </div>}
  </div>
}

export function useSubmissionStatus(member: Member, item: { id: string; status: Status; reason?: string | null } | null) {
  const id = item?.id ?? null
  const [state, setState] = useState<ReviewState | null>(item ? { status: item.status, reason: item.reason ?? null } : null)
  const [polling, setPolling] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [slow, setSlow] = useState(false)
  const checking = state?.status === 'checking'

  useEffect(() => {
    setState(item ? { status: item.status, reason: item.reason ?? null } : null)
    setPolling(true)
    setSlow(false)
    // Only reset when the tracked submission changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  useEffect(() => {
    if (!checking) { setSlow(false); return }
    const slowTimer = window.setTimeout(() => setSlow(true), 25_000)
    const stopTimer = window.setTimeout(() => setPolling(false), 90_000)
    return () => { window.clearTimeout(slowTimer); window.clearTimeout(stopTimer) }
  }, [checking])

  const { data, mutate } = useSWR(checking && polling && id ? [member.cacheKey, 'submission-status', id] : null, async () => {
    const listing = await communityRequest<Listing<Submission>>(member.role, 'mine?offset=0')
    return listing.rows.find(row => row.id === id) ?? null
  }, { refreshInterval: 1800, shouldRetryOnError: false, revalidateOnFocus: true })

  useEffect(() => {
    if (!data) return
    setState(previous => previous && previous.status === data.status && previous.reason === data.reason ? previous : { status: data.status, reason: data.reason })
  }, [data])

  async function refresh() {
    if (refreshing || !id) return
    setRefreshing(true)
    try {
      await communityRequest(member.role, 'recover-reviews', { queue: false }).catch(() => undefined)
      setPolling(true)
      await mutate()
    } catch { /* keep the current status */ }
    finally { setRefreshing(false) }
  }

  return { state: state ?? { status: 'checking' as Status, reason: null }, refresh, refreshing, slow }
}

export function ReviewProgressPanel({ member, item, label, onSettled, onDismiss }: {
  member: Member; item: { id: string; status: Status; reason?: string | null }; label: string;
  onSettled?: (status: Status) => void; onDismiss?: () => void
}) {
  const { state, refresh, refreshing, slow } = useSubmissionStatus(member, item)
  const [reported, setReported] = useState<Status | null>(null)

  useEffect(() => {
    if (state.status === 'checking' || reported === state.status) return
    setReported(state.status)
    onSettled?.(state.status)
  }, [state.status, reported, onSettled])

  return <section className="sc-card" aria-label={`AI review for your ${label.toLowerCase()}`}>
    <ReviewChecklist state={state} slow={slow} onRefresh={() => void refresh()} refreshing={refreshing} />
    {onDismiss && state.status !== 'checking' && <div className="sc-actions">
      <button type="button" className="sc-btn sc-btn-outline sc-btn-sm" onClick={onDismiss}>Dismiss</button>
    </div>}
  </section>
}
