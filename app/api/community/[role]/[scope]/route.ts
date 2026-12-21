import { z } from 'zod'
import { communityEnabled, communityError, communityJson, communityMember, forMember, getCommunityIdentity, readCommunity } from '@/lib/community/server'
import { dispatchCommunityRevision, recoverCommunityModeration } from '@/lib/community/dispatch'
import { postKinds, subjects } from '@/lib/community/types'

const roles = z.enum(['student', 'teacher'])
const uuid = z.uuid()
const draft = z.strictObject({ title: z.string().max(140), body: z.string().max(2500), subject: z.enum(subjects), kind: z.enum(postKinds) })
const submit = z.strictObject({ requestId: uuid, target: uuid.optional(), edit: uuid.optional(), title: z.string().trim().min(1).max(140).optional(), body: z.string().trim().min(1).max(2500), subject: z.enum(subjects).optional(), kind: z.enum(postKinds).optional() })
const interaction = z.discriminatedUnion('action', [
  z.strictObject({ id: uuid, action: z.enum(['like','unlike']) }),
  z.strictObject({ id: uuid, action: z.literal('report'), reason: z.enum(['privacy','bullying','unsafe','off_topic','other']) }),
])
const decision = z.strictObject({ revisionId: uuid, reportId: uuid.optional(), action: z.enum(['approve','decline','remove','dismiss','escalate','acknowledge']), reason: z.enum(['privacy','bullying','unsafe','off_topic','clarity']).optional(), confirmed: z.literal(true).optional() })
const reading = new Set(['member','feed','thread','replies','mine','queue','reports','safeguarding','unread','notices','draft'])
const writing = new Set(['submit','interact','review','notices','draft','recover'])
type Context = { params: Promise<{ role: string; scope: string }> }

async function parseBody(request: Request): Promise<unknown> {
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json' || !request.body) return null
  const reader = request.body.getReader(), decoder = new TextDecoder('utf-8', { fatal: true })
  let raw = '', bytes = 0
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) return JSON.parse(raw + decoder.decode())
      if ((bytes += value.byteLength) > 16000) { await reader.cancel(); return null }
      raw += decoder.decode(value, { stream: true })
    }
  } catch { return null }
}

function invalid() { return communityJson({ error: 'Check the fields and try again.' }, 400) }

export async function GET(request: Request, context: Context) {
  const { role, scope } = await context.params
  const parsed = roles.safeParse(role)
  if (!communityEnabled() || !parsed.success || !reading.has(scope)) return communityJson({ error: 'Not found.' }, 404)
  try {
    const member = await getCommunityIdentity(parsed.data)
    if (!member) return communityJson({ error: 'Sign in to open the community.' }, 401)
    const query = new URL(request.url).searchParams, id = query.get('id'), rawOffset = query.get('offset') ?? '0'
    const offset = Number(rawOffset)
    if (!/^\d{1,5}$/.test(rawOffset) || offset > 50000 || (id && !uuid.safeParse(id).success)) return invalid()
    if ((scope === 'thread' || scope === 'replies') && !id) return invalid()
    const result = scope === 'draft'
      ? await forMember<object>('draft', member, { p_context: id ?? null, p_payload: null })
      : await readCommunity<object>(member, scope, id ?? undefined, offset)
    return communityJson(result)
  } catch (error) { return communityError(error) }
}

export async function POST(request: Request, context: Context) {
  const { role, scope } = await context.params
  const parsed = roles.safeParse(role)
  if (!communityEnabled() || !parsed.success || !writing.has(scope)) return communityJson({ error: 'Not found.' }, 404)
  const site = request.headers.get('sec-fetch-site')
  if (site && site !== 'same-origin') return communityJson({ error: 'Forbidden.' }, 403)
  try {
    const member = await getCommunityIdentity(parsed.data)
    if (!member) return communityJson({ error: 'Sign in to open the community.' }, 401)
    const payload = await parseBody(request)
    if (scope === 'submit') {
      const result = submit.safeParse(payload)
      if (!result.success) return invalid()
      const data = result.data
      const recorded = await forMember<{ itemId: string; revisionId: string; retryAt: string }>('submit', member, {
        p_request: data.requestId, p_target: data.target ?? null, p_edit: data.edit ?? null, p_title: data.title ?? null,
        p_body: data.body, p_subject: data.subject ?? null, p_kind: data.kind ?? null,
      })
      await dispatchCommunityRevision(recorded.revisionId)
      return communityJson({ itemId: recorded.itemId, retryAt: recorded.retryAt }, 202)
    }
    if (scope === 'interact') {
      const result = interaction.safeParse(payload)
      if (!result.success) return invalid()
      const data = result.data
      return communityJson(await forMember<object>('interact', member, { p_item: data.id, p_action: data.action, p_reason: data.action === 'report' ? data.reason : null }))
    }
    if (scope === 'review') {
      const result = decision.safeParse(payload)
      if (!result.success) return invalid()
      const data = result.data
      if (data.action === 'approve' && !data.confirmed) return invalid()
      return communityJson(await forMember<object>('review', member, { p_revision: data.revisionId, p_report: data.reportId ?? null, p_action: data.action, p_reason: data.reason ?? null }))
    }
    if (scope === 'notices') {
      const result = z.strictObject({ id: uuid }).safeParse(payload)
      if (!result.success) return invalid()
      return communityJson(await forMember<object>('receipt', member, { p_notice: result.data.id }))
    }
    if (scope === 'draft') {
      const result = z.strictObject({ id: uuid.optional(), draft }).safeParse(payload)
      if (!result.success) return invalid()
      return communityJson(await forMember<object>('draft', member, { p_context: result.data.id ?? null, p_payload: result.data.draft }))
    }
    if (scope === 'recover' && z.strictObject({}).safeParse(payload).success) {
      const access = await communityMember(member.role, member.account)
      if (!access?.moderator) return communityJson({ error: 'Teacher moderator access is required.' }, 403)
      return communityJson(await recoverCommunityModeration())
    }
    return invalid()
  } catch (error) { return communityError(error) }
}
