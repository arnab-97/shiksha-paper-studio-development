import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { generateGeminiReply, generateGeminiStructuredReply, StorybookGeminiError } from './gemini'

const input = { apiKey: 'fixture', systemInstruction: 'Test fixture', turns: [] }
const run = () => generateGeminiStructuredReply(input, value => value === true ? value : undefined)
const candidate = (finishReason: string, text = 'true') => Response.json({ candidates: [{ finishReason, content: { parts: [{ text }] } }] })
const failure = (status: number, error: unknown, headers?: HeadersInit) => Response.json({ error }, { status, headers })
const type = (kind: string) => (error: unknown) => error instanceof StorybookGeminiError && error.kind === kind

for (const [kind, response] of [
  ['truncated', () => candidate('MAX_TOKENS')],
  ['invalid', () => candidate('STOP', '{broken')],
  ['refused', () => candidate('SAFETY')],
  ['configuration', () => failure(403, { status: 'PERMISSION_DENIED' })],
  ['temporary-quota', () => failure(429, { status: 'RESOURCE_EXHAUSTED' }, { 'Retry-After': '7' })],
  ['daily-quota', () => failure(429, { details: [{ violations: [{ quotaId: 'RequestsPerDayPerProjectPerModel', quotaDimensions: { model: 'test' } }] }] })],
] as const) test(`${kind} is surfaced without switching or calling again`, async context => {
  const fetch = context.mock.method(globalThis, 'fetch', async () => response())
  await assert.rejects(run(), error => type(kind)(error) && (kind !== 'temporary-quota' || (error as StorybookGeminiError).retryAfterMs === 7000))
  assert.equal(fetch.mock.callCount(), 1)
})

test('unconfirmed timeout does not resend', async context => {
  const fetch = context.mock.method(globalThis, 'fetch', async () => { throw new DOMException('Timed out', 'TimeoutError') })
  await assert.rejects(run(), error => type('timeout')(error) && (error as StorybookGeminiError).status === 504)
  assert.equal(fetch.mock.callCount(), 1)
})

test('confirmed unavailable model and model-specific capacity allow approved fallbacks', async context => {
  let calls = 0
  const fetch = context.mock.method(globalThis, 'fetch', async () => ++calls === 1 ? failure(404, { status: 'NOT_FOUND' }) : candidate('STOP'))
  assert.equal(await run(), true)
  assert.equal(fetch.mock.callCount(), 2)
  calls = 0
  fetch.mock.mockImplementation(async () => ++calls === 1 ? failure(429, { details: [{ violations: [{ quotaId: 'RequestsPerMinute', quotaDimensions: { model: 'first' } }] }] }) : candidate('STOP'))
  assert.equal(await run(), true)
  assert.equal(fetch.mock.callCount(), 4)
})

test('a busy model falls back to the next approved model', async context => {
  let calls = 0
  const fetch = context.mock.method(globalThis, 'fetch', async () => ++calls === 1
    ? failure(503, { error: { status: 'UNAVAILABLE', message: 'This model is currently experiencing high demand.' } })
    : candidate('STOP'))
  assert.equal(await run(), true)
  assert.equal(fetch.mock.callCount(), 2)
})

test('student chat keeps its existing defaults', async context => {
  const mocked = context.mock.method(globalThis, 'fetch', async (_url: string, _opts: RequestInit) => candidate('STOP', 'hello'))
  assert.equal(await generateGeminiReply(input), 'hello')
  const options = mocked.mock.calls[0]?.arguments[1] as RequestInit | undefined
  assert.ok(options?.body)
  const request = JSON.parse(String(options.body))
  assert.equal(request.generationConfig.maxOutputTokens, 700)
  assert.equal(request.generationConfig.responseMimeType, undefined)
})
