import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { SHARED_RESOURCE_BUCKET, sharedFolder, sharedObjectName } from '@/lib/shared-resources'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!UUID_PATTERN.test(id)) return NextResponse.json({ error: 'Resource not found.' }, { status: 404 })

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sign in to share resources.' }, { status: 401 })

  const { data: resource } = await supabase.from('shared_resources').select('id').eq('id', id).maybeSingle()
  if (!resource) return NextResponse.json({ error: 'Resource not found.' }, { status: 404 })

  const { data: pendingFiles, error: pendingError } = await supabase
    .from('shared_resource_files')
    .select('id,file_type')
    .eq('resource_id', id)
    .is('uploaded_at', null)
  if (pendingError) return NextResponse.json({ error: 'The upload status could not be checked.' }, { status: 500 })
  if (!pendingFiles?.length) return NextResponse.json({ uploaded: 0 })

  const admin = createAdminClient()
  const { data: objects, error: listError } = await admin.storage
    .from(SHARED_RESOURCE_BUCKET)
    .list(sharedFolder(user.id, id), { limit: 100 })
  if (listError) return NextResponse.json({ error: 'The upload status could not be checked.' }, { status: 500 })

  const storedNames = new Set((objects ?? []).map(object => object.name))
  const readyIds = pendingFiles
    .filter(file => storedNames.has(sharedObjectName(file.id, file.file_type)))
    .map(file => file.id)
  const missingCount = pendingFiles.length - readyIds.length

  if (readyIds.length) {
    const { error: updateError } = await supabase
      .from('shared_resource_files')
      .update({ uploaded_at: new Date().toISOString() })
      .in('id', readyIds)
    if (updateError) return NextResponse.json({ error: 'The uploaded files could not be finalized.' }, { status: 500 })
  }

  if (missingCount) {
    return NextResponse.json(
      { error: `${missingCount} ${missingCount === 1 ? 'file did' : 'files did'} not finish uploading. Remove the resource and try again.`, uploaded: readyIds.length },
      { status: 409 },
    )
  }

  return NextResponse.json({ uploaded: readyIds.length })
}
