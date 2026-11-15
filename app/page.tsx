import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { EducatorWorkspace } from './workspace'

export default async function Page() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const [papers, books, students, assessments] = await Promise.all([
    supabase.from('question_papers').select('id,title,subject,class_level,total_marks,status,question_count,created_at').order('created_at', { ascending: false }).limit(8),
    supabase.from('textbooks').select('id,title,subject,class_level,status,page_count,created_at').order('created_at', { ascending: false }),
    supabase.from('students').select('id,student_id,full_name,class_level,section,email,is_active,created_at').order('class_level').order('section').order('full_name'),
    supabase.from('assessments').select('id,status', { count: 'exact' }),
  ])

  return <EducatorWorkspace
    email={user.email ?? 'Educator'}
    papers={papers.data ?? []}
    textbooks={books.data ?? []}
    students={students.data ?? []}
    studentsCount={students.data?.length ?? 0}
    assessmentsCount={assessments.count ?? 0}
  />
}
