import 'server-only'
import { createGoogle } from '@ai-sdk/google'
import { APICallError, streamText } from 'ai'
import { storybookHttpError, storyModels, StorybookGeminiError } from './ai/gemini'
import { schoolRules } from './storybook-ai'
import { countProseWords, proseRanges, type ProseInput } from './storybook-prose-format'

const safety = ['HARASSMENT', 'HATE_SPEECH', 'SEXUALLY_EXPLICIT', 'DANGEROUS_CONTENT'].map(category => ({ category: `HARM_CATEGORY_${category}`, threshold: 'BLOCK_LOW_AND_ABOVE' }))

export async function streamStoryProse(key: string, input: ProseInput, saved: string, signal: AbortSignal, append: (delta: string) => Promise<boolean>) {
  const google = createGoogle({ apiKey: key })
  const [min, max] = proseRanges[input.range]
  const written = countProseWords(saved)
  const target = Math.round((min + max) / 2)
  const prompt = JSON.stringify({ idea: input.idea, language: input.language || 'Use the language of the idea', tone: input.tone || 'Warm and imaginative', ...(saved ? { alreadyWritten: saved } : {}) })
  const system = [schoolRules,
    'Write original, continuous story prose only. No title, page markers, Markdown, prefaces, or notes to the reader. Use short paragraphs, clear action, specific details, and dialogue where useful. Give the story a beginning, a meaningful change, and a satisfying ending.',
    `The finished story, including any existing text, must contain ${min} to ${max} words. Aim for approximately ${target} and reserve room for the ending.`,
    saved ? `Continue after the supplied prose without quoting, rewriting, or summarizing it. The existing prose contains ${written} words. Write only the missing continuation and bring the story to an ending within ${max - written} more words.` : '',
  ].filter(Boolean).join(' ')
  let previousError: StorybookGeminiError | undefined
  for (const model of storyModels) {
    let hasText = false
    try {
      const result = streamText({
        model: google(model), system, prompt, maxRetries: 0, abortSignal: signal,
        timeout: { totalMs: 95_000, firstChunkMs: 30_000, chunkMs: 18_000 },
        maxOutputTokens: Math.min(10_000, Math.max(1024, (max - written) * 5 + 400)),
        providerOptions: { google: { safetySettings: safety, ...(/^gemini-3[.-]/.test(model) ? { thinkingConfig: { thinkingLevel: 'minimal' } } : {}) } },
        onError: () => {},
      })
      for await (const part of result.fullStream) {
        if (part.type === 'text-delta') {
          hasText ||= !!part.text.trim()
          if (await append(part.text)) return 'limit'
        } else if (part.type === 'error') throw part.error
        else if (part.type === 'finish') {
          if (part.finishReason === 'content-filter' || ['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII', 'MODEL_ARMOR', 'RECITATION', 'ESCALATION'].includes(part.rawFinishReason ?? '')) return 'safety'
          return part.finishReason === 'stop' ? 'stop' : 'interrupted'
        }
      }
      return 'interrupted'
    } catch (error) {
      if (!APICallError.isInstance(error) || !error.statusCode || error.statusCode < 400 || error.statusCode > 599) throw error
      const classified = await storybookHttpError(new Response(error.responseBody, { status: error.statusCode, headers: error.responseHeaders }))
      if (hasText || signal.aborted || !['unavailable', 'model-capacity'].includes(classified.kind)) throw classified
      previousError = classified
    }
  }
  throw previousError ?? new StorybookGeminiError('unavailable', 'The AI service is unavailable.', 503)
}
