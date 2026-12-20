import { strict as assert } from 'node:assert'
import { test, type TestContext } from 'node:test'
import { z } from 'zod'
import { GEMINI_CHAT_MODEL } from './gemini'
import { extractJsonObject, nvidiaChat, NvidiaServiceError } from './nvidia'

const schema = z.object({ suggested_marks: z.number().min(0).max(2) })
const parse = (text: string) => schema.parse(extractJsonObject(text))
const dataUrl = 'data:image/png;base64,dGVzdA=='
const options = {
  model: 'fixture',
  messages: [{ role: 'user' as const, content: [{ type: 'text', text: 'Review the answer' }, { type: 'image_url', image_url: { url: dataUrl } }] }],
  json: true,
  maxAttempts: 1,
}

const nvidia = (content: string, finish_reason = 'stop') => Response.json({ choices: [{ finish_reason, message: { content } }] })
const gemini = (text: string) => Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'Internal thinking', thought: true }, { text }] } }] })
const unavailable = () => Response.json({ error: 'unavailable' }, { status: 503 })

function mockProviders(context: TestContext, primary: () => Response, fallback: () => Response) {
  const originalKeys = { NVIDIA_API_KEY: process.env.NVIDIA_API_KEY, GCP_API_KEY: process.env.GCP_API_KEY }
  Object.assign(process.env, { NVIDIA_API_KEY: 'fixture', GCP_API_KEY: 'fixture' })
  context.after(() => {
    for (const [name, value] of Object.entries(originalKeys)) {
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
    }
  })
  return context.mock.method(globalThis, 'fetch', async (url: string, _init: RequestInit) => url.endsWith('/chat/completions') ? primary() : fallback())
}

test('a valid NVIDIA grade does not use the fallback', async context => {
  const fetch = mockProviders(context, () => nvidia('{"suggested_marks":1}'), unavailable)
  assert.deepEqual(await nvidiaChat(options, parse), { suggested_marks: 1 })
  assert.equal(fetch.mock.callCount(), 1)
})

test('NVIDIA vision failure sends the original image to the current Gemini model', async context => {
  const fetch = mockProviders(context, unavailable, () => gemini('{"suggested_marks":2}'))
  assert.deepEqual(await nvidiaChat(options, parse), { suggested_marks: 2 })
  assert.equal(fetch.mock.callCount(), 2)
  const [url, init] = fetch.mock.calls[1].arguments
  assert.ok(String(url).endsWith(`/models/${encodeURIComponent(GEMINI_CHAT_MODEL)}:generateContent`))
  assert.ok(init?.body)
  assert.deepEqual(JSON.parse(String(init.body)).contents[0].parts, [
    { text: 'Review the answer' },
    { inlineData: { mimeType: 'image/png', data: 'dGVzdA==' } },
  ])
})

test('out-of-range and malformed marks never become suggestions', async context => {
  const fetch = mockProviders(context, () => nvidia('{"suggested_marks":3}'), () => gemini('{"suggested_marks":1}'))
  assert.deepEqual(await nvidiaChat(options, parse), { suggested_marks: 1 })
  fetch.mock.mockImplementation(async (url: Parameters<typeof globalThis.fetch>[0]) => String(url).endsWith('/chat/completions') ? nvidia('{"suggested_marks":3}') : gemini('{invalid}'))
  context.mock.method(console, 'warn', () => {})
  await assert.rejects(nvidiaChat(options, parse), { name: 'NvidiaServiceError', status: 502 })
})

test('an explicit content filter does not trigger a fallback', async context => {
  const fetch = mockProviders(context, () => nvidia('', 'content_filter'), () => gemini('{"suggested_marks":1}'))
  await assert.rejects(nvidiaChat(options, parse), (error: unknown) => error instanceof NvidiaServiceError && error.status === 422)
  assert.equal(fetch.mock.callCount(), 1)
})
