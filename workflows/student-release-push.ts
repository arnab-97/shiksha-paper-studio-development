import { RetryableError } from 'workflow'
import { deliverReleaseBatch } from '@/lib/student-push-delivery'

async function deliverBatch(assessmentId: string, kind: 'exam' | 'result', cursor: string | null) {
  'use step'
  try { return await deliverReleaseBatch(assessmentId, kind, cursor) }
  catch { throw new RetryableError('Student push delivery will retry.', { retryAfter: '125s' }) }
}

export async function deliverStudentRelease(assessmentId: string, kind: 'exam' | 'result') {
  'use workflow'
  let cursor: string | null = null
  do { cursor = await deliverBatch(assessmentId, kind, cursor) } while (cursor)
}
