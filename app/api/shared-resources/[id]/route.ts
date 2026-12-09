import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { SHARED_RESOURCE_BUCKET } from '@/lib/shared-resources'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!UUID_PATTERN.test(id)) return NextResponse.json({ error: 'Resource not found.' }, { status: 404 })

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sign in to manage resources.' }, { status: 401 })

  const { data: resource } = await supabase.from('shared_resources').select('id').eq('id', id).maybeSingle()
  if (!resource) return NextResponse.json({ error: 'Resource not found.' }, { status: 404 })

  const { data: files } = await supabase.from('shared_resource_files').select('storage_path').eq('resource_id', id)
  const { error: deleteError } = await supabase.from('shared_resources').delete().eq('id', id)
  if (deleteError) return NextResponse.json({ error: 'The resource could not be removed.' }, { status: 500 })

  const paths = (files ?? []).map(file => file.storage_path)
  if (paths.length) {
    const { error: storageError } = await createAdminClient().storage.from(SHARED_RESOURCE_BUCKET).remove(paths)
    if (storageError) console.error('[v0] Shared resource files could not be removed from storage:', storageError.message)
  }

  return NextResponse.json({ ok: true })
}
