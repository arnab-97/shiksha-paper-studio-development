'use client'

import { useEffect, useRef, useState } from 'react'
import { Bot, Send, Sparkles, User } from 'lucide-react'

type ChatMessage = { id: string; role: 'user' | 'assistant'; content: string; created_at: string }

type ChatResponse = {
  reply?: string
  messagesUsed?: number
  messageLimit?: number
  error?: string
  limitReached?: boolean
}

const SUGGESTIONS = [
  'What is your name?',
  'Who created you?',
  'Explain photosynthesis simply',
  'Give me a quick study tip',
]

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

function hoursUntil(iso: string) {
  const hours = Math.max(0, Math.ceil((Date.parse(iso) - Date.now()) / 3_600_000))
  return hours
}

export function StudentChatClient({ initialMessages, initialUsed, messageLimit }: { initialMessages: ChatMessage[]; initialUsed: number; messageLimit: number }) {
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [messagesUsed, setMessagesUsed] = useState(initialUsed)
  const [limitReached, setLimitReached] = useState(initialUsed >= messageLimit)
  const scrollRef = useRef<HTMLDivElement>(null)

  const remaining = messageLimit - messagesUsed

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, sending])

  async function sendMessage(text: string) {
    const trimmed = text.trim()
    if (!trimmed || sending || limitReached) return
    setSending(true)
    setError('')
    setDraft('')
    const now = new Date().toISOString()
    setMessages(previous => [...previous, { id: `local-${now}`, role: 'user', content: trimmed, created_at: now }])

    try {
      const response = await fetch('/api/student/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: trimmed }),
      })
      const data = (await response.json()) as ChatResponse
      if (!response.ok) {
        if (data.limitReached) {
          setLimitReached(true)
          setMessagesUsed(data.messagesUsed ?? messageLimit)
        }
        setError(data.error || 'The chatbot could not reply just now. Please try again.')
        return
      }
      if (!data.reply) {
        setError('The chatbot sent an empty reply. Please try again.')
        return
      }
      setMessagesUsed(data.messagesUsed ?? messagesUsed + 1)
      if ((data.messagesUsed ?? 0) >= messageLimit) setLimitReached(true)
      setMessages(previous => [...previous, { id: `reply-${now}`, role: 'assistant', content: data.reply as string, created_at: new Date().toISOString() }])
    } catch {
      setError('Network trouble — the message did not reach the chatbot. Please try again.')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="chat-shell">
      <div className="chat-quota" role="status">
        <Sparkles size={14} aria-hidden="true" />
        <span>
          {limitReached
            ? `Daily limit reached — all ${messageLimit} messages used. Fresh messages arrive in about ${hoursUntil(new Date(Date.now() + 60_000).toISOString())}+ hours as the 24-hour window slides.`
            : `${remaining} of ${messageLimit} messages left today`}
        </span>
      </div>

      <div className="chat-thread" ref={scrollRef} aria-live="polite">
        {messages.map(message => (
          <div key={message.id} className={`chat-row chat-row-${message.role}`}>
            <span className="chat-avatar" aria-hidden="true">
              {message.role === 'assistant' ? <Bot size={16} /> : <User size={16} />}
            </span>
            <div className="chat-bubble">
              <p>{message.content}</p>
              <time>{formatTime(message.created_at)}</time>
            </div>
          </div>
        ))}
        {sending && (
          <div className="chat-row chat-row-assistant">
            <span className="chat-avatar" aria-hidden="true"><Bot size={16} /></span>
            <div className="chat-bubble chat-bubble-typing">
              <span /><span /><span />
            </div>
          </div>
        )}
      </div>

      {!messages.length && !sending && (
        <div className="chat-suggestions">
          {SUGGESTIONS.map(suggestion => (
            <button key={suggestion} type="button" onClick={() => sendMessage(suggestion)} disabled={sending || limitReached}>
              {suggestion}
            </button>
          ))}
        </div>
      )}

      {error && <p className="chat-error" role="alert">{error}</p>}

      <form
        className="chat-composer"
        onSubmit={event => {
          event.preventDefault()
          sendMessage(draft)
        }}
      >
        <input
          value={draft}
          onChange={event => setDraft(event.target.value)}
          placeholder={limitReached ? 'Come back when your messages reset' : 'Ask anything…'}
          maxLength={1200}
          disabled={sending || limitReached}
          aria-label="Message to the chatbot"
        />
        <button type="submit" disabled={sending || limitReached || !draft.trim()} aria-label="Send message">
          <Send size={16} aria-hidden="true" />
        </button>
      </form>
    </div>
  )
}
