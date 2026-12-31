import { RetryableError } from 'workflow'
import { loadOrCreateTodaySet, SprintError } from '@/lib/daily-sprint'
import { indiaDate } from '@/lib/portal-time'
import { createAdminClient } from '@/lib/supabase/admin'

type SprintClass = { ownerId: string; classLevel: number }

async function listActiveClasses(date: string) {
  'use step'
  const classes = new Map<string, SprintClass>()
  if (date !== indiaDate()) return []
  const admin = createAdminClient()
  const pageSize = 500
  let cursor: string | undefined
  for (;;) {
    const query = admin.from('students').select('id,owner_id,class_level').eq('is_active', true).order('id').limit(pageSize)
    const { data, error } = await (cursor ? query.gt('id', cursor) : query)
    if (error) throw new Error('Daily Sprint could not list active classes.')
    for (const student of data) {
      classes.set(`${student.owner_id}:${student.class_level}`, { ownerId: student.owner_id, classLevel: student.class_level })
    }
    if (data.length < pageSize) return [...classes.values()]
    cursor = data[data.length - 1].id
  }
}

async function prepareClass(date: string, target: SprintClass) {
  'use step'
  if (date !== indiaDate()) return 'expired'
  const admin = createAdminClient()
  const { data, error } = await admin.from('students').select('id').eq('owner_id', target.ownerId).eq('class_level', target.classLevel).eq('is_active', true).limit(1).maybeSingle()
  if (error) throw new RetryableError('Daily Sprint could not verify the active class.', { retryAfter: '2 minutes' })
  if (!data) return 'inactive'
  try {
    await loadOrCreateTodaySet(admin, { ...target, date })
    return 'ready'
  } catch (error) {
    if (error instanceof SprintError && error.status === 409) return 'no-source'
    throw new RetryableError(`Daily Sprint did not publish for Class ${target.classLevel} on ${date}.`, { retryAfter: '2 minutes' })
  }
}
prepareClass.maxRetries = 2

export async function prepareDailySprints(date: string) {
  'use workflow'
  const classes = await listActiveClasses(date)
  const counts = { ready: 0, 'no-source': 0, expired: 0, inactive: 0, failed: 0 }
  for (let offset = 0; offset < classes.length; offset += 4) {
    const batch = await Promise.allSettled(classes.slice(offset, offset + 4).map(target => prepareClass(date, target)))
    for (const result of batch) {
      if (result.status === 'fulfilled') counts[result.value] += 1
      else counts.failed += 1
    }
  }
  if (counts.failed) throw new Error(`${counts.failed} of ${classes.length} Daily Sprint classes failed on ${date}.`)
  return counts
}
