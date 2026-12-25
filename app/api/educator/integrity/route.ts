import { listIntegrityEvents } from '@/lib/exam-integrity'
import { educatorJson, getSignedInEducator } from '@/lib/educator-auth'

export async function GET() {
  const educator = await getSignedInEducator()
  if (!educator) return educatorJson({ error: 'Sign in to view the integrity audit.' }, 401)
  try { return educatorJson({ events: await listIntegrityEvents(educator.admin, educator.id) }) }
  catch { return educatorJson({ error: 'Integrity events could not be loaded.' }, 503) }
}
