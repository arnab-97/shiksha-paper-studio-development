import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { getStudentSession } from '@/lib/student-session'
import { SHARED_RESOURCE_BUCKET, SHARED_URL_SECONDS } from '@/lib/shared-resources'
import { StudentPortalHeader } from '../student-portal-header'
import { StudentResourceList, type StudentSharedResource } from './student-resource-list'

export const metadata = { title: 'Shared resources | shiksha.studio', description: 'Study materials shared with you by your teacher.' }

type ResourceRow = { id: string; title: string; description: string | null; created_at: string }
type FileRow = { id: string; resource_id: string; file_name: string; file_type: string; file_size: number; storage_path: string }

export default async function StudentResourcesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const params = await searchParams
  const initialQuery = typeof params.q === 'string' ? params.q.slice(0, 80) : ''
  const session = await getStudentSession()
  if (!session) redirect('/student/login')

  const admin = createAdminClient()
  const [{ data: student }, { data: recipients }] = await Promise.all([
    admin.from('students').select('id,owner_id,full_name,is_active').eq('id', session.studentId).maybeSingle(),
    admin.from('shared_resource_recipients').select('resource_id').eq('student_id', session.studentId),
  ])
  if (!student?.is_active) redirect('/student/login')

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

  const fileCount = sharedResources.reduce((total, resource) => total + resource.files.length, 0)

  return (
    <div className="portal-page">
      <StudentPortalHeader studentName={student.full_name} current="resources" />
      <main id="student-main" tabIndex={-1} className="portal-container">
        <section className="portal-hero" aria-labelledby="resources-heading">
          <div>
            <span className="portal-eyebrow">Student workspace</span>
            <h1 id="resources-heading" className="portal-title">Shared resources</h1>
            <p className="portal-lede">Find notes, worksheets, and reference material from your teacher. Files open in a new tab.</p>
          </div>
          <p className="field-page-count">{sharedResources.length} {sharedResources.length === 1 ? 'resource' : 'resources'} · {fileCount} {fileCount === 1 ? 'file' : 'files'}</p>
        </section>
        <StudentResourceList resources={sharedResources} initialQuery={initialQuery} />
      </main>
    </div>
  )
}
