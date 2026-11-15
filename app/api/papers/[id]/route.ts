import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    return NextResponse.json({ error: 'Question paper not found.' }, { status: 404 })
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 })

  const { data: paper, error: lookupError } = await supabase.from('question_papers').select('id,status').eq('id', id).eq('owner_id', user.id).maybeSingle()
  if (lookupError || !paper) return NextResponse.json({ error: 'Question paper not found.' }, { status: 404 })
  if (paper.status !== 'draft') return NextResponse.json({ error: 'Only draft papers can be deleted. Keep this paper to preserve its review history.' }, { status: 409 })

  const [{ count: questionCount, error: questionError }, { count: assessmentCount, error: assessmentError }] = await Promise.all([
    supabase.from('questions').select('id', { count: 'exact', head: true }).eq('paper_id', id),
    supabase.from('assessments').select('id', { count: 'exact', head: true }).eq('paper_id', id),
  ])
  if (questionError || assessmentError) return NextResponse.json({ error: 'Could not check whether this draft is in use.' }, { status: 500 })
  if ((questionCount ?? 0) > 0 || (assessmentCount ?? 0) > 0) return NextResponse.json({ error: 'This draft has saved questions or assessments, so it cannot be deleted safely.' }, { status: 409 })

  const { error: deleteError } = await supabase.from('question_papers').delete().eq('id', id).eq('owner_id', user.id)
  if (deleteError) return NextResponse.json({ error: 'Could not delete this draft.' }, { status: 500 })
  return NextResponse.json({ success: true })
}
