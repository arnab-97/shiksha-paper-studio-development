import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'

const manualQuestionSchema = z.object({
  question_text: z.string().trim().min(8).max(3000),
  question_type: z.enum(['MCQ', 'Short answer', 'Long answer', 'True/False', 'Fill in the blank', 'Assertion-Reason', 'Match the following', 'Case-based']),
  options: z.array(z.object({ label: z.string().min(1).max(8), text: z.string().trim().min(1).max(500) })).max(8),
  correct_answer: z.string().trim().max(3000),
  explanation: z.string().trim().max(4000),
  marking_scheme: z.string().trim().max(4000),
  marks: z.number().positive().max(100),
  difficulty: z.enum(['Easy', 'Moderate', 'Difficult']),
  chapter: z.string().trim().max(180),
  topic: z.string().trim().max(180),
  learning_objective: z.string().trim().max(500),
})

const reviewSchema = z.object({
  decisions: z.array(z.object({ id: z.string().uuid(), status: z.enum(['approved', 'rejected', 'pending']) })).min(1).max(200),
}).refine(value => new Set(value.decisions.map(decision => decision.id)).size === value.decisions.length, { message: 'Question IDs must be unique.' })
const deleteSchema = z.object({ questionId: z.string().uuid() })

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id: paperId } = await context.params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 })

  const parsed = manualQuestionSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Check the question fields and try again.' }, { status: 400 })
  const question = parsed.data
  if (question.question_type === 'MCQ' && question.options.length < 2) {
    return NextResponse.json({ error: 'Multiple-choice questions need at least two answer options.' }, { status: 400 })
  }
  if (question.question_type !== 'MCQ' && question.options.length) {
    return NextResponse.json({ error: 'Answer options are only supported for multiple-choice questions.' }, { status: 400 })
  }

  const { data: paper, error: paperError } = await supabase.from('question_papers')
    .select('id,status').eq('id', paperId).eq('owner_id', user.id).single()
  if (paperError || !paper) return NextResponse.json({ error: 'The selected paper was not found.' }, { status: 404 })
  if (paper.status === 'approved' || paper.status === 'published') {
    return NextResponse.json({ error: 'This paper is already finalized and cannot be edited.' }, { status: 409 })
  }

  const { data: saved, error: saveError } = await supabase.from('questions').insert({
    owner_id: user.id,
    paper_id: paperId,
    textbook_id: null,
    question_text: question.question_text,
    question_type: question.question_type,
    options: question.options,
    correct_answer: question.correct_answer || null,
    explanation: question.explanation || null,
    marking_scheme: question.marking_scheme || null,
    marks: question.marks,
    difficulty: question.difficulty,
    chapter: question.chapter || null,
    topic: question.topic || null,
    source_page: null,
    learning_objective: question.learning_objective || null,
    verification_status: 'requires_review',
    approval_status: 'pending',
  }).select('id').single()
  if (saveError || !saved) return NextResponse.json({ error: 'The question could not be saved.' }, { status: 500 })

  const { data: questions, error: countError } = await supabase.from('questions').select('id,marks').eq('paper_id', paperId).eq('owner_id', user.id)
  if (countError) return NextResponse.json({ error: 'Question saved, but paper totals could not be updated.' }, { status: 500 })
  const totalMarks = (questions ?? []).reduce((total, item) => total + Number(item.marks), 0)
  const { error: updateError } = await supabase.from('question_papers').update({
    total_marks: totalMarks,
    question_count: questions?.length ?? 0,
    status: 'review',
    updated_at: new Date().toISOString(),
  }).eq('id', paperId).eq('owner_id', user.id)
  if (updateError) return NextResponse.json({ error: 'Question saved, but paper status could not be updated.' }, { status: 500 })

  return NextResponse.json({ id: saved.id, questionCount: questions?.length ?? 0 }, { status: 201 })
}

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

  const { data: allQuestions, error: stateError } = await supabase.from('questions').select('approval_status,marks').eq('paper_id', paperId).eq('owner_id', user.id)
  if (stateError) return NextResponse.json({ error: 'Decisions were saved, but the paper state could not be updated.' }, { status: 500 })
  const marksTotal = (allQuestions ?? []).reduce((total, question) => total + Number(question.marks), 0)
  const allApproved = Boolean(allQuestions?.length) && allQuestions!.every(question => question.approval_status === 'approved')
  const paperStatus = allApproved ? 'approved' : 'review'
  const { error: paperError } = await supabase.from('question_papers').update({ status: paperStatus, question_count: allQuestions?.length ?? 0, total_marks: marksTotal, updated_at: new Date().toISOString() }).eq('id', paperId).eq('owner_id', user.id)
  if (paperError) return NextResponse.json({ error: 'Review decisions were saved, but the paper state could not be updated.' }, { status: 500 })

  return NextResponse.json({ saved: parsed.data.decisions.length, paperStatus, marksTotal, targetMarks: marksTotal, marksComplete: true })
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id: paperId } = await context.params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 })
  const parsed = deleteSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Choose a rejected question to remove.' }, { status: 400 })

  const { data: paper, error: paperError } = await supabase.from('question_papers').select('id,status').eq('id', paperId).eq('owner_id', user.id).maybeSingle()
  if (paperError || !paper) return NextResponse.json({ error: 'The selected paper was not found.' }, { status: 404 })
  if (paper.status === 'approved' || paper.status === 'published') return NextResponse.json({ error: 'Finalized papers cannot be changed.' }, { status: 409 })

  const { data: question, error: questionError } = await supabase.from('questions').select('id,approval_status').eq('id', parsed.data.questionId).eq('paper_id', paperId).eq('owner_id', user.id).maybeSingle()
  if (questionError || !question) return NextResponse.json({ error: 'The question was not found.' }, { status: 404 })
  if (question.approval_status !== 'rejected') return NextResponse.json({ error: 'Only a question already marked rejected can be removed.' }, { status: 409 })

  const { error: deleteError } = await supabase.from('questions').delete().eq('id', question.id).eq('paper_id', paperId).eq('owner_id', user.id)
  if (deleteError) return NextResponse.json({ error: 'The rejected question could not be removed.' }, { status: 500 })
  const { data: remaining, error: remainingError } = await supabase.from('questions').select('approval_status,marks').eq('paper_id', paperId).eq('owner_id', user.id)
  if (remainingError) return NextResponse.json({ error: 'The question was removed, but paper totals could not be refreshed.' }, { status: 500 })

  const marksTotal = (remaining ?? []).reduce((total, item) => total + Number(item.marks), 0)
  const allApproved = Boolean(remaining?.length) && remaining!.every(item => item.approval_status === 'approved')
  const paperStatus = allApproved ? 'approved' : remaining?.length ? 'review' : 'draft'
  const { error: updateError } = await supabase.from('question_papers').update({ question_count: remaining?.length ?? 0, total_marks: marksTotal, status: paperStatus, updated_at: new Date().toISOString() }).eq('id', paperId).eq('owner_id', user.id)
  if (updateError) return NextResponse.json({ error: 'The question was removed, but the paper status could not be updated.' }, { status: 500 })

  return NextResponse.json({ deleted: true, questionCount: remaining?.length ?? 0, paperStatus, marksTotal })
}
