'use server'

import { refresh } from 'next/cache'
import { getCatalog } from '@/lib/library/catalog'
import { BOOK_ID, canRead } from '@/lib/library/catalog-core'
import { getLibraryStudent } from '@/lib/library/student'

type BookmarkState = { saved?: boolean; message: string; error?: boolean }

export async function updateBookmark(_: BookmarkState, form: FormData): Promise<BookmarkState> {
  const unavailable = { message: 'This book is not available to your account.', error: true }
  const id = form.get('book')
  const intent = form.get('intent')
  if (typeof id !== 'string' || !BOOK_ID.test(id) || (intent !== 'save' && intent !== 'remove')) return unavailable
  try {
    const student = await getLibraryStudent()
    if (!student) return { message: 'Sign in again to update your shelf.', error: true }
    const work = (await getCatalog()).byId.get(id)
    if (!work || !canRead(work, student.studentClass)) return unavailable
    const bookmarks = student.admin.from('student_library_bookmarks')
    const { error } = intent === 'save'
      ? await bookmarks.upsert({ student_id: student.id, work_id: work.id }, { onConflict: 'student_id,work_id', ignoreDuplicates: true })
      : await bookmarks.delete().eq('student_id', student.id).in('work_id', [work.id, ...work.aliases])
    if (error) return { message: 'Your shelf could not be updated. Try again.', error: true }
    refresh()
    const saved = intent === 'save'
    return { saved, message: saved ? 'Saved to My Shelf.' : 'Removed from My Shelf.' }
  } catch {
    return { message: 'Your shelf could not be updated. Try again.', error: true }
  }
}
