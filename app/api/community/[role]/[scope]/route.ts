import { z } from 'zod'
import { generateText, Output } from 'ai'
import { CommunityError, communityEnabled, communityError, communityJson, communityMember, communityRpc, forMember, getCommunityIdentity, readCommunity } from '@/lib/community/server'
import { communityImageLimit, postKinds, subjects, type SubmissionResult } from '@/lib/community/types'
import { dispatchCommunityRevision } from '@/lib/community/dispatch'
import { normalizeCommunityImage } from '@/lib/community/image'
import { documentSchema, plainText } from '@/lib/storybook-schema'
import { storyNode } from '@/lib/storybook-editor'

const roles = z.enum(['student', 'teacher'])
const uuid = z.uuid()
const maxEncodedImage = Math.ceil(communityImageLimit / 3) * 4
const document = documentSchema.refine(doc => {
  if (Buffer.byteLength(JSON.stringify(doc)) > 7800) return false
  try { storyNode(doc); return true } catch { return false }
}, 'Simplify the formatting and try again.')
const body = z.string().max(2500)
const draft = z.strictObject({ title: z.string().max(140), body, subject: z.enum(subjects), kind: z.enum(postKinds), document: document.optional() })
const submit = z.strictObject({
  requestId: uuid, target: uuid.optional(), edit: uuid.optional(), title: z.string().trim().min(1).max(140).optional(),
  body, document: document.optional(), subject: z.enum(subjects).optional(), kind: z.enum(postKinds).optional(),
  image: z.strictObject({ data: z.string().min(1).max(maxEncodedImage), alt: z.string().trim().min(1).max(160) }).optional(),
  keepImage: z.literal(true).optional(),
})
const interaction = z.discriminatedUnion('action', [
  z.strictObject({ id: uuid, action: z.enum(['like','unlike']) }),
  z.strictObject({ id: uuid, action: z.literal('report'), reason: z.enum(['privacy','bullying','unsafe','off_topic','other']) }),
])
const reportAction = z.strictObject({ revisionId: uuid, reportId: uuid, action: z.enum(['remove','dismiss','escalate','acknowledge']) })
const ideaInput = z.strictObject({ subject: z.enum(subjects), kind: z.enum(postKinds) })
const ideaOutput = z.object({ title: z.string().max(140), body: z.string().max(550) })
const reading = new Set(['member','feed','thread','replies','mine','queue','review-settings','reports','safeguarding','unread','notices','draft','image','avatar'])
const writing = new Set(['submit','delete-post','review-action','review-settings','recover-reviews','interact','report-action','notices','draft','idea'])
type Context = { params: Promise<{ role: string; scope: string }> }

async function parseBody(request: Request, maxBytes: number): Promise<unknown> {
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json' || !request.body) return null
  const reader = request.body.getReader(), decoder = new TextDecoder('utf-8', { fatal: true })
  let raw = '', bytes = 0
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) return JSON.parse(raw + decoder.decode())
      if ((bytes += value.byteLength) > maxBytes) { await reader.cancel(); return null }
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
    if (!member) return communityJson({ error: 'Sign in to open Study Circle.' }, 401)
    if (scope === 'member') {
      const access = await communityMember(member.role, member.account)
      return access ? communityJson(access) : communityJson({ error: 'This account cannot join Study Circle.' }, 403)
    }
    if (scope === 'review-settings') return communityJson(await forMember<object>('ai_review_settings', member))
    if (scope === 'queue' && member.role !== 'teacher') return communityJson({ error: 'Teacher review access is required.' }, 403)
    if (scope === 'mine' || scope === 'queue') {
      await communityRpc<number>('recover_reviews', { p_role: member.role, p_account: member.account, p_queue: scope === 'queue' }).catch(() => 0)
    }
    if (scope === 'avatar') {
      const rawId = new URL(request.url).searchParams.get('id')
      if (rawId && !uuid.safeParse(rawId).success) return invalid()
      try {
        const avatar = await forMember<{ data: string }>('avatar', member, { p_item: rawId ?? null })
        return new Response(new Uint8Array(Buffer.from(avatar.data, 'base64')), { headers: {
          'Content-Type': 'image/png', 'Cache-Control': 'private, max-age=300', 'X-Content-Type-Options': 'nosniff',
          'Cross-Origin-Resource-Policy': 'same-origin',
        } })
      } catch (error) {
        if (error instanceof CommunityError && error.status === 404) return new Response(null, { status: 404, headers: { 'Cache-Control': 'private, no-store' } })
        throw error
      }
    }
    const query = new URL(request.url).searchParams, id = query.get('id'), rawOffset = query.get('offset') ?? '0'
    const offset = Number(rawOffset)
    if (!/^\d{1,5}$/.test(rawOffset) || offset > 50000 || (id && !uuid.safeParse(id).success)) return invalid()
    if ((scope === 'thread' || scope === 'replies' || scope === 'image') && !id) return invalid()
    if (scope === 'image') {
      const image = await forMember<{ data: string }>('image', member, { p_revision: id })
      return new Response(new Uint8Array(Buffer.from(image.data, 'base64')), { headers: {
        'Content-Type': 'image/webp', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
        'Cross-Origin-Resource-Policy': 'same-origin',
      } })
    }
    const result = scope === 'draft'
      ? await forMember<object>('draft', member, { p_context: id ?? null, p_payload: null })
      : ['feed','thread','replies','mine','queue','reports','safeguarding'].includes(scope)
        ? await forMember<object>('read_rich', member, { p_scope: scope, p_target: id ?? null, p_offset: offset })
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
    if (!member) return communityJson({ error: 'Sign in to open Study Circle.' }, 401)
    if (scope === 'idea' && member.role !== 'teacher') return communityJson({ error: 'This tool is available to teachers.' }, 403)
    if ((scope === 'submit' || scope === 'idea') && !await communityMember(member.role, member.account)) return communityJson({ error: 'This account cannot join Study Circle.' }, 403)
    const payload = await parseBody(request, scope === 'submit' ? maxEncodedImage + 32000 : 16000)
    if (scope === 'submit') {
      const result = submit.safeParse(payload)
      if (!result.success) return invalid()
      const data = result.data
      const text = (data.document ? plainText(data.document) : data.body).trim()
      if (!text || text.length > 2500 || (data.keepImage && (!data.edit || data.image))) return invalid()
      const image = data.image ? await normalizeCommunityImage(data.image.data) : null
      const recorded = await forMember<SubmissionResult & { revisionId: string }>('post', member, {
        p_request: data.requestId, p_target: data.target ?? null, p_edit: data.edit ?? null, p_title: data.title ?? null,
        p_body: text, p_subject: data.subject ?? null, p_kind: data.kind ?? null, p_document: data.document ?? null,
        p_image: image, p_alt: data.image?.alt ?? null, p_keep_image: !!data.keepImage,
      })
      if (recorded.status === 'checking') await dispatchCommunityRevision(recorded.revisionId)
      return communityJson({ itemId: recorded.itemId, retryAt: recorded.retryAt, status: recorded.status }, recorded.status === 'checking' ? 202 : 201)
    }
    if (scope === 'review-settings') {
      const result = z.strictObject({ enabled: z.boolean() }).safeParse(payload)
      if (!result.success) return invalid()
      return communityJson(await forMember<object>('ai_review_settings', member, { p_enabled: result.data.enabled }))
    }
    if (scope === 'recover-reviews') {
      const result = z.strictObject({ queue: z.boolean().optional() }).safeParse(payload)
      if (!result.success) return invalid()
      const recovered = await communityRpc<number>('recover_reviews', { p_role: member.role, p_account: member.account, p_queue: result.data.queue === true && member.role === 'teacher' })
      return communityJson({ recovered })
    }
    if (scope === 'review-action') {
      const result = z.strictObject({ revisionId: uuid, action: z.enum(['approve', 'decline']) }).safeParse(payload)
      if (!result.success) return invalid()
      return communityJson(await forMember<object>('decide_review', member, { p_revision: result.data.revisionId, p_action: result.data.action }))
    }
    if (scope === 'delete-post') {
      const result = z.strictObject({ id: uuid }).safeParse(payload)
      if (!result.success) return invalid()
      return communityJson(await forMember<object>('delete_post', member, { p_item: result.data.id }))
    }
    if (scope === 'interact') {
      const result = interaction.safeParse(payload)
      if (!result.success) return invalid()
      const data = result.data
      return communityJson(await forMember<object>('interact', member, { p_item: data.id, p_action: data.action, p_reason: data.action === 'report' ? data.reason : null }))
    }
    if (scope === 'report-action') {
      const result = reportAction.safeParse(payload)
      if (!result.success) return invalid()
      const data = result.data
      return communityJson(await forMember<object>('handle_report', member, { p_revision: data.revisionId, p_report: data.reportId, p_action: data.action }))
    }
    if (scope === 'idea') {
      const result = ideaInput.safeParse(payload)
      if (!result.success) return invalid()
      await forMember('reserve_idea', member)
      try {
        const { output } = await generateText({
          model: 'google/gemini-3.5-flash-lite',
          output: Output.object({ schema: ideaOutput }),
          prompt: `Write one short, classroom-friendly ${result.data.kind.toLowerCase()} for a ${result.data.subject} discussion for school students. Use plain text, no links or personal details, and return a title and body.`,
          abortSignal: AbortSignal.timeout(15_000), maxRetries: 0, maxOutputTokens: 400,
        })
        return communityJson(output)
      } catch {
        return communityJson({ error: 'AI ideas are unavailable right now. You can still write and publish your post.' }, 503)
      }
    }
    if (scope === 'notices') {
      const result = z.strictObject({ id: uuid }).safeParse(payload)
      if (!result.success) return invalid()
      return communityJson(await forMember<object>('receipt', member, { p_notice: result.data.id }))
    }
    if (scope === 'draft') {
      const result = z.strictObject({ id: uuid.optional(), draft }).safeParse(payload)
      if (!result.success) return invalid()
      const values = result.data.draft
      const text = values.document ? plainText(values.document) : values.body
      if (text.length > 2500) return invalid()
      return communityJson(await forMember<object>('draft', member, { p_context: result.data.id ?? null, p_payload: { ...values, body: text } }))
    }
    return invalid()
  } catch (error) { return communityError(error) }
}
