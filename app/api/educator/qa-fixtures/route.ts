import { educatorJson, foreignEducatorRequest, getSignedInEducator } from '@/lib/educator-auth'
import { applyPortalFixtures, QA_EXAM_SCENARIOS, QA_NOTIFICATION_STATES, QA_SYLLABUS_TEMPLATE } from '@/lib/portal-fixtures'

export async function GET() {
  const educator = await getSignedInEducator()
  if (!educator) return educatorJson({ error: 'Sign in to view QA fixtures.' }, 401)
  return educatorJson({
    available: process.env.NODE_ENV !== 'production',
    notifications: QA_NOTIFICATION_STATES,
    examScenarios: QA_EXAM_SCENARIOS,
    syllabus: QA_SYLLABUS_TEMPLATE,
  })
}

export async function POST(request: Request) {
  if (foreignEducatorRequest(request)) return educatorJson({ error: 'Forbidden.' }, 403)
  const educator = await getSignedInEducator()
  if (!educator) return educatorJson({ error: 'Sign in to apply QA fixtures.' }, 401)
  if (process.env.NODE_ENV === 'production') return educatorJson({ error: 'QA fixtures are only available in development and QA environments.' }, 403)
  try { return educatorJson(await applyPortalFixtures(educator.admin, educator.id)) }
  catch { return educatorJson({ error: 'QA fixtures could not be applied.' }, 503) }
}
