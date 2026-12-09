import { redirect } from 'next/navigation'
import Link from 'next/link'
import { BookOpenCheck, LogOut } from 'lucide-react'
import { createAdminClient } from '@/lib/supabase/admin'
import { getStudentSession } from '@/lib/student-session'
import { SHARED_RESOURCE_BUCKET, SHARED_URL_SECONDS } from '@/lib/shared-resources'
import { StudentResourceList, type StudentSharedResource } from './student-resource-list'

export const metadata = { title: 'Shared resources | shiksha.studio', description: 'Study materials shared with you by your teacher.' }

type ResourceRow = { id: string; title: string; description: string | null; created_at: string }
type FileRow = { id: string; resource_id: string; file_name: string; file_type: string; file_size: number; storage_path: string }

export default async function StudentResourcesPage() {
  const session = await getStudentSession()
  if (!session) redirect('/student/login')

  const admin = createAdminClient()
  const { data: student } = await admin
    .from('students')
    .select('id,owner_id,full_name,is_active')
    .eq('id', session.studentId)
    .maybeSingle()
  if (!student?.is_active) redirect('/student/login')

  const { data: recipients } = await admin.from('shared_resource_recipients').select('resource_id').eq('student_id', student.id)
  const resourceIds = (recipients ?? []).map(row => row.resource_id)
  const { data: resourceRows } = resourceIds.length
    ? await admin
      .from('shared_resources')
      .select('id,title,description,created_at')
      .in('id', resourceIds)
      .eq('owner_id', student.owner_id)
      .order('created_at', { ascending: false })
    : { data: [] as ResourceRow[] }
  const resources: ResourceRow[] = resourceRows ?? []

  const visibleIds = resources.map(resource => resource.id)
  const { data: fileRows } = visibleIds.length
    ? await admin
      .from('shared_resource_files')
      .select('id,resource_id,file_name,file_type,file_size,storage_path')
      .in('resource_id', visibleIds)
      .not('uploaded_at', 'is', null)
      .order('position')
    : { data: [] as FileRow[] }

  const filesWithLinks = await Promise.all((fileRows ?? []).map(async file => {
    const { data } = await admin.storage.from(SHARED_RESOURCE_BUCKET).createSignedUrl(file.storage_path, SHARED_URL_SECONDS)
    return { ...file, url: data?.signedUrl ?? null }
  }))

  const sharedResources: StudentSharedResource[] = resources
    .map(resource => ({
      id: resource.id,
      title: resource.title,
      description: resource.description,
      created_at: resource.created_at,
      files: filesWithLinks
        .filter(file => file.resource_id === resource.id)
        .map(file => ({ id: file.id, name: file.file_name, type: file.file_type, size: file.file_size, url: file.url })),
    }))
    .filter(resource => resource.files.length > 0)

  return (
    <main className="student-portal">
      <header className="student-portal-header">
        <Link href="/student/assessments" className="brand-lockup">
          <span className="brand-symbol"><BookOpenCheck size={18} /></span>
          <span>shiksha<span className="brand-muted">.studio</span></span>
        </Link>
        <div>
          <span className="student-greeting">{student.full_name}</span>
          <Link className="text-button" href="/student/assessments">Assessments</Link>
          <form action="/api/student/logout" method="post">
            <button className="text-button" type="submit"><LogOut size={14} /> Sign out</button>
          </form>
        </div>
      </header>
      <div className="student-portal-content">
        <div className="student-section-heading">
          <div>
            <span className="eyebrow">FROM YOUR TEACHER</span>
            <h1>Shared resources</h1>
          </div>
        </div>
        <StudentResourceList resources={sharedResources} />
      </div>
    </main>
  )
}
