'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export async function createPaper(formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const title = String(formData.get('title') ?? '').trim()
  const board = String(formData.get('board') ?? '').trim()
  const subject = String(formData.get('subject') ?? '').trim()
  const examType = String(formData.get('exam_type') ?? '').trim()
  const classLevel = Number(formData.get('class_level'))
  const totalMarks = Number(formData.get('total_marks'))
  const durationMinutes = Number(formData.get('duration_minutes'))

  if (!title || !board || !subject || !examType || !Number.isInteger(classLevel) || classLevel < 1 || classLevel > 12 || !Number.isInteger(totalMarks) || totalMarks < 1 || totalMarks > 1000 || !Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 1440) {
    return { error: 'Please check the paper details and try again.' }
  }

  const { error } = await supabase.from('question_papers').insert({
    owner_id: user.id,
    title,
    board,
    class_level: classLevel,
    subject,
    exam_type: examType,
    total_marks: totalMarks,
    duration_minutes: durationMinutes,
    status: 'draft',
    question_count: 0,
  })

  if (error) return { error: 'We could not save this draft. Please try again.' }
  revalidatePath('/')
  return { success: true }
}

export async function signOut() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect('/login')
}
