import { getEducatorSprintOverview, loadOrCreateTodaySet, SprintError } from '@/lib/daily-sprint'
import { educatorJson, foreignEducatorRequest, getSignedInEducator, readEducatorJson } from '@/lib/educator-auth'
import { z } from 'zod'
import { sprintDifficulties, teachingMaterialCount, teachingMaterialTextLimit } from '@/lib/teaching-material'

export const maxDuration = 120

const generationOptions = z.strictObject({
  classLevel: z.number().int().min(1).max(12),
  chapterId: z.uuid().optional(),
  difficulty: z.enum(Object.keys(sprintDifficulties) as [keyof typeof sprintDifficulties, ...(keyof typeof sprintDifficulties)[]]).default('moderate'),
  materials: z.array(z.string().trim().min(1).max(teachingMaterialTextLimit)).max(teachingMaterialCount).default([]),
})

function cleanClass(value: unknown) {
  const number = typeof value === 'number' ? value : typeof value === 'string' && /^\d{1,2}$/.test(value) ? Number(value) : NaN
  return Number.isInteger(number) && number >= 1 && number <= 12 ? number : null
}

export async function GET(request: Request) {
  const educator = await getSignedInEducator()
  if (!educator) return educatorJson({ error: 'Sign in to manage Daily Sprints.' }, 401)
  const classLevel = cleanClass(new URL(request.url).searchParams.get('classLevel') ?? '')
  if (!classLevel) return educatorJson({ error: 'Choose a class from 1 to 12.' }, 400)
  try { return educatorJson(await getEducatorSprintOverview(educator.admin, educator.id, classLevel)) }
  catch { return educatorJson({ error: 'Daily Sprint details could not be loaded.' }, 503) }
}

export async function POST(request: Request) {
  if (foreignEducatorRequest(request)) return educatorJson({ error: 'Forbidden.' }, 403)
  const educator = await getSignedInEducator()
  if (!educator) return educatorJson({ error: 'Sign in to regenerate a Daily Sprint.' }, 401)
  const options = generationOptions.safeParse(await readEducatorJson(request))
  if (!options.success) return educatorJson({ error: 'Check your class, difficulty, chapter and teaching materials.' }, 400)
  const { admin, id: ownerId } = educator
  const { classLevel } = options.data
  try {
    const set = await loadOrCreateTodaySet(admin, { ...options.data, ownerId, regenerate: true })
    const overview = await getEducatorSprintOverview(admin, ownerId, classLevel)
    return educatorJson({ source: set.source, version: set.version, ...overview })
  } catch (error) {
    if (error instanceof SprintError) return educatorJson({ error: error.message }, error.status)
    return educatorJson({ error: 'Today’s set could not be regenerated. Please try again.' }, 503)
  }
}
