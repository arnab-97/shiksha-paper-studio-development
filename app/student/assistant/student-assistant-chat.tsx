'use client'

import { useState, type FormEvent, type KeyboardEvent } from 'react'
import useSWR from 'swr'
import { Bot, Send } from 'lucide-react'
import { CHAT_DAILY_LIMIT } from '@/lib/student-chat'

type ChatMessage = { id: string; role: 'user' | 'assistant'; content: string }
type ChatState = {
  alias: string
  messages: ChatMessage[]
  remaining: number
  resetsAt: string | null
}

const CHAT_ENDPOINT = '/api/student/chat'

async function fetchChat(url: string): Promise<ChatState> {
  const response = await fetch(url)
  if (!response.ok) throw new Error('Could not load the assistant.')
  return response.json()
}

function formatReset(iso: string) {
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

export function StudentAssistantChat() {
  const { data, error, isLoading, mutate } = useSWR<ChatState>(CHAT_ENDPOINT, fetchChat)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)

  const remaining = data?.remaining ?? 0
  const exhausted = Boolean(data) && remaining === 0

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const message = draft.trim()
    if (!message || sending || exhausted) return

    setSending(true)
    setSendError(null)
    try {
      const response = await fetch(CHAT_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message }),
      })
      const body = await response.json()
      if (!response.ok) {
        setSendError(body.error ?? 'Your message could not be sent.')
      } else {
        setDraft('')
      }
      await mutate()
    } catch {
      setSendError('Network problem. Check your connection and try again.')
    } finally {
      setSending(false)
    }
  }

  function submitOnEnter(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== 'Enter' || event.shiftKey) return
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    event.preventDefault()
    event.currentTarget.form?.requestSubmit()
  }

  return (
    <section aria-labelledby="chat-heading" className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <h2 id="chat-heading" className="sr-only">Chat with the study assistant</h2>

      <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3">
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {data
            ? exhausted
              ? `You have used all ${CHAT_DAILY_LIMIT} messages for now.${data.resetsAt ? ` More become available on ${formatReset(data.resetsAt)}.` : ''}`
              : `${remaining} of ${CHAT_DAILY_LIMIT} messages left in the next 24 hours.`
            : 'Loading your messages...'}
        </p>
        {data?.alias ? (
          <p className="text-sm font-medium text-foreground">You are chatting as {data.alias}</p>
        ) : null}
      </div>

      <div className="flex min-h-72 flex-col gap-3 rounded-lg border border-border bg-background p-4">
        {error ? <p role="alert" className="text-sm text-destructive">{error.message}</p> : null}
        {isLoading ? <p className="text-sm text-muted-foreground">Loading conversation...</p> : null}
        {data && data.messages.length === 0 ? (
          <p className="my-auto text-center text-sm text-muted-foreground">
            {"Ask a question about a topic, a practice problem, or how to plan your revision."}
          </p>
        ) : null}
        {data?.messages.map(message => (
          <article
            key={message.id}
            className={
              message.role === 'user'
                ? 'ml-auto max-w-[85%] rounded-lg bg-primary px-4 py-2.5 text-sm text-primary-foreground'
                : 'mr-auto flex max-w-[85%] gap-3 rounded-lg bg-muted px-4 py-2.5 text-sm text-foreground'
            }
          >
            {message.role === 'assistant' ? (
              <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-card" aria-hidden="true">
                <Bot size={14} />
              </span>
            ) : null}
            <p className="whitespace-pre-wrap leading-relaxed">
              <span className="sr-only">{message.role === 'user' ? 'You: ' : `${data.alias}: `}</span>
              {message.content}
            </p>
          </article>
        ))}
        {sending ? <p className="mr-auto text-sm text-muted-foreground">Thinking...</p> : null}
      </div>

      <form onSubmit={sendMessage} className="flex flex-col gap-2">
        <label htmlFor="assistant-message" className="text-sm font-medium text-foreground">Your question</label>
        <div className="flex items-end gap-3">
          <textarea
            id="assistant-message"
            value={draft}
            onChange={event => setDraft(event.target.value)}
            onKeyDown={submitOnEnter}
            disabled={exhausted || sending || !data}
            maxLength={1000}
            rows={2}
            placeholder="Ask about a topic or a practice question"
            className="min-h-12 flex-1 resize-y rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={exhausted || sending || !draft.trim() || !data}
            className="inline-flex h-12 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Send size={16} aria-hidden="true" />
            Send
          </button>
        </div>
        {sendError ? <p role="alert" className="text-sm text-destructive">{sendError}</p> : null}
      </form>
    </section>
  )
}
