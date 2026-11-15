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

export async function createStudent(_previousState: { error?: string; success?: boolean; studentId?: string; password?: string }, formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const studentId = String(formData.get('student_id') ?? '').trim()
  const fullName = String(formData.get('full_name') ?? '').trim()
  const classLevel = Number(formData.get('class_level'))
  const section = String(formData.get('section') ?? 'A').trim().toUpperCase()
  const email = String(formData.get('email') ?? '').trim() || null

  if (!/^[A-Za-z0-9_-]{2,40}$/.test(studentId) || fullName.length < 2 || fullName.length > 120 || !Number.isInteger(classLevel) || classLevel < 1 || classLevel > 12 || !/^[A-Z0-9-]{1,10}$/.test(section) || (email && !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email))) {
    return { error: 'Check the student details and try again.' }
  }

  const password = newStudentPassword()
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
