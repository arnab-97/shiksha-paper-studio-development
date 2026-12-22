'use client'

import { useState } from 'react'
import Link from 'next/link'
import useSWR from 'swr'
import { Button } from '@/components/ui/button'
import { feedback, type Listing, type Member, type Submission } from '@/lib/community/types'
import { Composer } from './composer'
import { CommunityContent } from './content'
import { CommunityPager } from './moderation'
import { communityPath, communityRequest } from './request'

const statuses = { checking: 'Checking', review: 'Awaiting teacher review', changes: 'Needs changes', published: 'Published', removed: 'Removed' }

export function Submissions({ member, retryAt, onSubmitted }: { member: Member; retryAt: string | null; onSubmitted: (retry: string) => void }) {
  const [page, setPage] = useState(0)
  const [editId, setEditId] = useState<string | null>(null)
  const scope = `mine?offset=${20 * page}`
  const { data, error, isLoading, mutate } = useSWR([member.cacheKey, scope], () => communityRequest<Listing<Submission>>(member.role, scope), { refreshInterval: 10000, shouldRetryOnError: false })
  const limit = [retryAt, data?.retryAt].filter((value): value is string => !!value).sort().at(-1) ?? null
  return <section aria-labelledby="private-submissions" className="flex flex-col gap-4">
    <div><h2 id="private-submissions" className="text-lg font-semibold">My submissions</h2><p className="text-sm text-muted-foreground">You can see your status and feedback here. Only approved submissions and images appear in the community.</p></div>
    {isLoading && <p role="status">Loading submissions…</p>}
    {error && <p role="alert" className="text-destructive">{error.message}</p>}
    {data && !data.rows.length && <p className="rounded-xl border border-dashed border-border p-5 text-muted-foreground">No submissions on this page yet.</p>}
    {!error && data?.rows.slice(0, 20).map(item => <article key={item.id} className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2"><h3 dir="auto" className="min-w-0 wrap-break-word font-semibold">{item.title ?? (item.depth === 2 ? 'Reply' : item.depth === 1 ? 'Comment' : 'Post')}</h3><span className="rounded-md bg-muted px-2 py-1 text-sm text-muted-foreground">{statuses[item.status]}</span></div>
      {item.body && <CommunityContent item={item} role={member.role} />}
      {item.reason && <p className="text-sm text-muted-foreground">{feedback[item.reason]}</p>}
      {item.threadId && <Link href={`${communityPath(member.role)}?thread=${item.threadId}`} className="self-start text-sm font-medium underline underline-offset-4">Open published discussion</Link>}
      {item.editable && editId !== item.id && <Button variant="outline" className="self-start" onClick={() => setEditId(item.id)}>Edit and resubmit</Button>}
      {item.editable && editId === item.id && <Composer member={member} retryAt={limit} edit={item} onClose={() => setEditId(null)} onSubmitted={value => { setEditId(null); onSubmitted(value); void mutate() }} />}
    </article>)}
    <CommunityPager page={page} hasMore={(data?.rows.length ?? 0) > 20} setPage={setPage} />
  </section>
}
