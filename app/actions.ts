'use server'

import { randomBytes, scrypt as scryptCallback } from 'node:crypto'
import { promisify } from 'node:util'
import { revalidatePath } from 'next/cache'

const scrypt = promisify(scryptCallback)

async function hashStudentPassword(password: string) {
  const salt = randomBytes(16).toString('hex')
  const derived = await scrypt(password, salt, 64) as Buffer
  return `scrypt:${salt}:${derived.toString('hex')}`
}

function newStudentPassword() {
  return randomBytes(18).toString('base64url')
}
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'

export async function createPaper(formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const title = String(formData.get('title') ?? '').trim()
  const board = String(formData.get('board') ?? '').trim()
  const subject = String(formData.get('subject') ?? '').trim()
  const examType = String(formData.get('exam_type') ?? '').trim()
  const classLevel = Number(formData.get('class_level'))
  const durationMinutes = Number(formData.get('duration_minutes'))

  if (!title || !board || !subject || !examType || !Number.isInteger(classLevel) || classLevel < 1 || classLevel > 12 || !Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 1440) {
    return { error: 'Please check the paper details and try again.' }
  }

  const { error } = await supabase.from('question_papers').insert({
    owner_id: user.id,
    title,
    board,
    class_level: classLevel,
    subject,
    exam_type: examType,
    total_marks: 1,
    duration_minutes: durationMinutes,
    status: 'draft',
    question_count: 0,
  })

  if (error) return { error: 'We could not save this draft. Please try again.' }
  revalidatePath('/')
  return { success: true }
}

export async function duplicatePaper(paperId: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(paperId)) return { error: 'The selected paper was not found.' }

  const { data: source, error: sourceError } = await supabase.from('question_papers')
    .select('title,board,class_level,subject,exam_type,total_marks,duration_minutes')
    .eq('id', paperId).eq('owner_id', user.id).maybeSingle()
  if (sourceError || !source) return { error: 'The selected paper was not found.' }

  const { data: sourceQuestions, error: questionsError } = await supabase.from('questions')
    .select('textbook_id,question_text,question_type,options,correct_answer,explanation,marking_scheme,marks,difficulty,chapter,topic,source_page,source_position,section_heading,learning_objective')
    .eq('paper_id', paperId).eq('owner_id', user.id).order('source_position', { ascending: true, nullsFirst: false }).order('created_at')
  if (questionsError) return { error: 'Questions could not be copied. The original paper is unchanged.' }

  const { data: copy, error: copyError } = await supabase.from('question_papers').insert({
    owner_id: user.id,
    title: `Copy of ${source.title}`.slice(0, 180),
    board: source.board,
    class_level: source.class_level,
    subject: source.subject,
    exam_type: source.exam_type,
    total_marks: source.total_marks,
    duration_minutes: source.duration_minutes,
    status: 'draft',
    question_count: 0,
  }).select('id').single()
  if (copyError || !copy) return { error: 'Could not create a copy of this paper.' }

  if (sourceQuestions?.length) {
    const copiedQuestions = sourceQuestions.map(question => ({
      ...question,
      owner_id: user.id,
      paper_id: copy.id,
      approval_status: 'pending',
      verification_status: 'requires_review',
    }))
    const { error: insertQuestionsError } = await supabase.from('questions').insert(copiedQuestions)
    if (insertQuestionsError) {
      await supabase.from('question_papers').delete().eq('id', copy.id).eq('owner_id', user.id)
      return { error: 'Could not copy the questions. The original paper is unchanged.' }
    }

    const totalMarks = sourceQuestions.reduce((sum, question) => sum + Number(question.marks), 0)
    const { error: updateError } = await supabase.from('question_papers').update({
      question_count: sourceQuestions.length,
      total_marks: totalMarks,
    }).eq('id', copy.id).eq('owner_id', user.id)
    if (updateError) {
      await supabase.from('questions').delete().eq('paper_id', copy.id).eq('owner_id', user.id)
      await supabase.from('question_papers').delete().eq('id', copy.id).eq('owner_id', user.id)
      return { error: 'Could not finish copying the questions. The original paper is unchanged.' }
    }
  }

  revalidatePath('/')
  return { id: copy.id }
}

export async function createStudent(_previousState: { error?: string; success?: boolean; studentId?: string; password?: string }, formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const studentId = String(formData.get('student_id') ?? '').trim()
  const fullName = String(formData.get('full_name') ?? '').trim()
  const classLevel = Number(formData.get('class_level'))
  const section = String(formData.get('section') ?? 'A').trim().toUpperCase()
  const email = String(formData.get('email') ?? '').trim() || null
  const password = String(formData.get('password') ?? '')

  if (!/^[A-Za-z0-9_-]{2,40}$/.test(studentId) || fullName.length < 2 || fullName.length > 120 || !Number.isInteger(classLevel) || classLevel < 1 || classLevel > 12 || !/^[A-Z0-9-]{1,10}$/.test(section) || (email && !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email))) {
    return { error: 'Check the student details and try again.' }
  }
  if (password.length < 12 || password.length > 128) return { error: 'Enter a student password between 12 and 128 characters.' }

  const passwordHash = await hashStudentPassword(password)
  const { error } = await supabase.from('students').insert({
    owner_id: user.id,
    student_id: studentId,
    password_hash: passwordHash,
    full_name: fullName,
    class_level: classLevel,
    section,
    email,
  })

  if (error) return { error: 'Could not add this student. The ID may already be in use in your school.' }
  revalidatePath('/')
  return { success: true, studentId, password }
}

export async function resetStudentPassword(_previousState: { error?: string; success?: boolean; studentId?: string; password?: string }, formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const id = String(formData.get('id') ?? '')
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: 'Student record not found.' }

  const password = newStudentPassword()
  const passwordHash = await hashStudentPassword(password)
  const { data, error } = await supabase.from('students').update({ password_hash: passwordHash }).eq('id', id).eq('owner_id', user.id).select('student_id').maybeSingle()
  if (error || !data) return { error: 'Could not reset this student password.' }
  revalidatePath('/')
  return { success: true, studentId: data.student_id, password }
}

export async function updateStudent(_previousState: { error?: string; success?: boolean }, formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const id = String(formData.get('id') ?? '')
  const studentId = String(formData.get('student_id') ?? '').trim()
  const fullName = String(formData.get('full_name') ?? '').trim()
  const classLevel = Number(formData.get('class_level'))
  const section = String(formData.get('section') ?? '').trim().toUpperCase()
  const email = String(formData.get('email') ?? '').trim() || null
  const password = String(formData.get('password') ?? '')
  const passwordConfirmation = String(formData.get('password_confirmation') ?? '')

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return { error: 'Student record not found.' }
  if (!/^[A-Za-z0-9_-]{2,40}$/.test(studentId) || fullName.length < 2 || fullName.length > 120 || !Number.isInteger(classLevel) || classLevel < 1 || classLevel > 12 || !/^[A-Z0-9-]{1,10}$/.test(section) || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    return { error: 'Check the student details and try again.' }
  }
  if (password || passwordConfirmation) {
    if (password.length < 12 || password.length > 128 || password !== passwordConfirmation) return { error: 'Enter a matching password of at least 12 characters, or leave both password fields blank.' }
  }

  const updates: { student_id: string; full_name: string; class_level: number; section: string; email: string | null; password_hash?: string } = {
    student_id: studentId,
    full_name: fullName,
    class_level: classLevel,
    section,
    email,
  }
  if (password) updates.password_hash = await hashStudentPassword(password)

  const { data, error } = await supabase.from('students').update(updates).eq('id', id).eq('owner_id', user.id).select('id').maybeSingle()
  if (error) return { error: 'Could not update this student. Check that the student ID is not already in use.' }
  if (!data) return { error: 'Student record not found.' }
  revalidatePath('/')
  return { success: true }
}

export async function deleteStudent(_previousState: { error?: string; success?: boolean }, formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const id = String(formData.get('id') ?? '')
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return { error: 'Student record not found.' }

  const { data: student, error: lookupError } = await supabase.from('students').select('id').eq('id', id).eq('owner_id', user.id).maybeSingle()
  if (lookupError || !student) return { error: 'Student record not found.' }

  const { error: deactivateError } = await supabase.from('students').update({ is_active: false }).eq('id', id).eq('owner_id', user.id)
  if (deactivateError) return { error: 'Could not remove this student.' }

  const admin = createAdminClient()
  const [{ count: attemptCount, error: attemptsError }, { count: assignmentCount, error: assignmentsError }] = await Promise.all([
    admin.from('student_attempts').select('id', { count: 'exact', head: true }).eq('student_id', id),
    admin.from('assessment_assignments').select('student_id', { count: 'exact', head: true }).eq('student_id', id),
  ])

  if (attemptsError || assignmentsError) {
    revalidatePath('/')
    return { error: 'The student was deactivated, but history could not be checked. Their records were kept; try again later.' }
  }
  if ((attemptCount ?? 0) > 0 || (assignmentCount ?? 0) > 0) {
    revalidatePath('/')
    return { error: 'This student has assessment history or assignments. They were deactivated instead so results are preserved.' }
  }

  const { error: deleteError } = await supabase.from('students').delete().eq('id', id).eq('owner_id', user.id)
  if (deleteError) {
    revalidatePath('/')
    return { error: 'Could not permanently delete this student. They were deactivated and their records were kept.' }
  }

  revalidatePath('/')
  return { success: true }
}

export async function setStudentActive(formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const id = String(formData.get('id') ?? '')
  const isActive = formData.get('is_active') === 'true'
  if (!/^[0-9a-f-]{36}$/i.test(id)) return

  await supabase.from('students').update({ is_active: isActive }).eq('id', id).eq('owner_id', user.id)
  revalidatePath('/')
}

export async function signOut() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect('/login')
}
