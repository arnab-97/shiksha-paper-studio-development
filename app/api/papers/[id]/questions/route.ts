import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'

const reviewSchema = z.object({
  decisions: z.array(z.object({ id: z.string().uuid(), status: z.enum(['approved', 'rejected', 'pending']) })).min(1).max(30),
}).refine(value => new Set(value.decisions.map(decision => decision.id)).size === value.decisions.length, { message: 'Question IDs must be unique.' })

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id: paperId } = await context.params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 })
  const parsed = reviewSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Review decisions are invalid.' }, { status: 400 })

  const { data: existing, error: queryError } = await supabase.from('questions').select('id').eq('paper_id', paperId).eq('owner_id', user.id).in('id', parsed.data.decisions.map(decision => decision.id))
  if (queryError) return NextResponse.json({ error: 'Questions could not be loaded.' }, { status: 500 })
  if ((existing?.length ?? 0) !== parsed.data.decisions.length) return NextResponse.json({ error: 'One or more questions were not found.' }, { status: 404 })

  const updates = await Promise.all(parsed.data.decisions.map(decision => supabase.from('questions').update({
    approval_status: decision.status,
    verification_status: decision.status === 'approved' ? 'verified' : 'requires_review',
  }).eq('id', decision.id).eq('paper_id', paperId).eq('owner_id', user.id)))
  if (updates.some(result => result.error)) return NextResponse.json({ error: 'Some review decisions could not be saved. Refresh and check each question.' }, { status: 500 })

  const { data: allQuestions, error: stateError } = await supabase.from('questions').select('approval_status').eq('paper_id', paperId).eq('owner_id', user.id)
  if (stateError) return NextResponse.json({ error: 'Decisions were saved, but the paper state could not be updated.' }, { status: 500 })
  const paperStatus = allQuestions?.length && allQuestions.every(question => question.approval_status === 'approved') ? 'approved' : 'review'
  const { error: paperError } = await supabase.from('question_papers').update({ status: paperStatus, question_count: allQuestions?.length ?? 0, updated_at: new Date().toISOString() }).eq('id', paperId).eq('owner_id', user.id)
  if (paperError) return NextResponse.json({ error: 'Review decisions were saved, but the paper status could not be updated.' }, { status: 500 })

  return NextResponse.json({ saved: parsed.data.decisions.length, paperStatus })
}
