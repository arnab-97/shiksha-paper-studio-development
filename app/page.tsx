import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { EducatorWorkspace } from './workspace'
import { communityMember } from '@/lib/community/server'

const PAPER_PAGE_SIZE = 20
const PAPER_STATUSES = ['draft', 'review', 'approved', 'published', 'archived'] as const

type PageSearchParams = {
  section?: string
  paperPage?: string
  paperQuery?: string
  paperClass?: string
  paperStatus?: string
}

export default async function Page({ searchParams }: { searchParams: Promise<PageSearchParams> }) {
  const params = await searchParams
  const section = params.section ?? 'Overview'
  const paperQuery = (params.paperQuery ?? '').trim().replace(/[%_]/g, ' ').slice(0, 80)
  const paperClass = /^(?:[1-9]|1[0-2])$/.test(params.paperClass ?? '') ? Number(params.paperClass) : null
  const paperStatus = PAPER_STATUSES.find(status => status === params.paperStatus) ?? null
  const paperPageValue = /^\d+$/.test(params.paperPage ?? '') ? Number(params.paperPage) : 1
  let paperPage = Math.max(1, Math.min(5000, paperPageValue))

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const [papers, approvedPapers, books, students, assessments, sharedResources, community, paperReviewCountResult] = await Promise.all([
    supabase.from('question_papers').select('id,title,subject,class_level,total_marks,status,question_count,created_at', { count: 'exact' }).eq('owner_id', user.id).order('created_at', { ascending: false }).limit(8),
    supabase.from('question_papers').select('id,title,class_level,status').eq('owner_id', user.id).eq('status', 'approved').order('created_at', { ascending: false }),
    supabase.from('textbooks').select('id,title,subject,class_level,status,page_count,created_at').eq('owner_id', user.id).order('created_at', { ascending: false }),
    supabase.from('students').select('id,student_id,full_name,class_level,section,email,is_active,created_at').eq('owner_id', user.id).order('class_level').order('section').order('full_name'),
    supabase.from('assessments').select('id,title,paper_id,status,starts_at,ends_at,access_code_expires_at,access_code_hash,results_released,created_at,question_pdf_path', { count: 'exact' }).eq('owner_id', user.id).order('created_at', { ascending: false }),
    supabase.from('shared_resources').select('id,title,description,created_at,shared_resource_files(id,file_name,file_type,file_size,uploaded_at,position),shared_resource_recipients(student_id)').eq('owner_id', user.id).order('created_at', { ascending: false }),
    communityMember('teacher', user.id).catch(() => null),
    supabase.from('question_papers').select('id', { count: 'exact', head: true }).eq('owner_id', user.id).eq('status', 'review'),
  ])

  const assessmentIds = (assessments.data ?? []).map(assessment => assessment.id)
  const [{ data: assignments }, { data: attempts }, { data: paperDetails }] = await Promise.all([
    assessmentIds.length ? supabase.from('assessment_assignments').select('assessment_id,student_id').in('assessment_id', assessmentIds) : Promise.resolve({ data: [] as { assessment_id: string; student_id: string }[] }),
    assessmentIds.length ? supabase.from('student_attempts').select('assessment_id,status').in('assessment_id', assessmentIds) : Promise.resolve({ data: [] as { assessment_id: string; status: string }[] }),
    supabase.from('question_papers').select('id,title,class_level,status').eq('owner_id', user.id),
  ])
  const assignmentCounts = new Map<string, number>()
  const attemptCounts = new Map<string, number>()
  for (const row of assignments ?? []) assignmentCounts.set(row.assessment_id, (assignmentCounts.get(row.assessment_id) ?? 0) + 1)
  for (const row of attempts ?? []) attemptCounts.set(row.assessment_id, (attemptCounts.get(row.assessment_id) ?? 0) + 1)
  const paperById = new Map((paperDetails ?? []).map(paper => [paper.id, paper]))
  const managedAssessments = (assessments.data ?? []).map(({ access_code_hash, ...assessment }) => ({
    ...assessment,
    has_access_code: Boolean(access_code_hash),
    assignment_count: assignmentCounts.get(assessment.id) ?? 0,
    assigned_student_ids: (assignments ?? []).filter(row => row.assessment_id === assessment.id).map(row => row.student_id),
    attempts_count: attemptCounts.get(assessment.id) ?? 0,
    paper_class_level: paperById.get(assessment.paper_id)?.class_level ?? null,
    paper_title: paperById.get(assessment.paper_id)?.title ?? 'Question paper',
  }))

  let paperLibrary: NonNullable<typeof papers.data> = []
  let paperLibraryCount = 0
  let paperPageCount = 1
  let paperLibraryError = false
  if (section === 'Question papers') {
    const loadPaperPage = (page: number) => {
      let query = supabase.from('question_papers').select('id,title,subject,class_level,total_marks,status,question_count,created_at', { count: 'exact' }).eq('owner_id', user.id)
      if (paperQuery) query = query.ilike('title', `%${paperQuery}%`)
      if (paperClass) query = query.eq('class_level', paperClass)
      if (paperStatus) query = query.eq('status', paperStatus)
      return query.order('created_at', { ascending: false }).range((page - 1) * PAPER_PAGE_SIZE, page * PAPER_PAGE_SIZE - 1)
    }
    let libraryResult = await loadPaperPage(paperPage)
    paperLibraryError = Boolean(libraryResult.error)
    paperLibraryCount = libraryResult.count ?? 0
    paperPageCount = Math.max(1, Math.ceil(paperLibraryCount / PAPER_PAGE_SIZE))
    if (!paperLibraryError && paperPage > paperPageCount) {
      paperPage = paperPageCount
      libraryResult = await loadPaperPage(paperPage)
      paperLibraryError = Boolean(libraryResult.error)
    }
    paperLibrary = libraryResult.data ?? []
  }

  return <EducatorWorkspace
    community={!!community}
    communityMemberKey={community?.cacheKey ?? null}
    email={user.email ?? 'Educator'}
    papers={papers.data ?? []}
    papersCount={papers.count ?? 0}
    paperReviewCount={paperReviewCountResult.count ?? 0}
    paperLibrary={paperLibrary ?? []}
    paperLibraryCount={paperLibraryCount}
    paperLibraryError={paperLibraryError}
    paperPage={paperPage}
    paperPageCount={paperPageCount}
    paperQuery={paperQuery}
    paperClass={paperClass ? String(paperClass) : ''}
    paperStatus={paperStatus ?? ''}
    approvedPapers={approvedPapers.data ?? []}
    textbooks={books.data ?? []}
    students={students.data ?? []}
    studentsCount={students.data?.length ?? 0}
    assessmentsCount={assessments.count ?? 0}
    assessments={managedAssessments}
    sharedResources={sharedResources.data ?? []}
  />
}
