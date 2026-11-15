import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    return NextResponse.json({ error: 'Textbook not found.' }, { status: 404 })
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 })

  const { data: textbook, error: lookupError } = await supabase.from('textbooks').select('id,file_path').eq('id', id).eq('owner_id', user.id).maybeSingle()
  if (lookupError || !textbook) return NextResponse.json({ error: 'Textbook not found.' }, { status: 404 })

  const { count, error: usageError } = await supabase.from('questions').select('id', { count: 'exact', head: true }).eq('textbook_id', id)
  if (usageError) return NextResponse.json({ error: 'Could not check whether this source is in use.' }, { status: 500 })
  if ((count ?? 0) > 0) return NextResponse.json({ error: 'This source is linked to saved questions and cannot be deleted. Keep it in your library for those records.' }, { status: 409 })

  const { error: deleteError } = await supabase.from('textbooks').delete().eq('id', id).eq('owner_id', user.id)
  if (deleteError) return NextResponse.json({ error: 'Could not delete this textbook.' }, { status: 500 })
  if (textbook.file_path) {
    const { error: storageError } = await supabase.storage.from('school-textbooks').remove([textbook.file_path])
    if (storageError) return NextResponse.json({ error: 'The textbook record was deleted, but its stored file could not be removed.' }, { status: 500 })
  }

  return NextResponse.json({ success: true })
}
