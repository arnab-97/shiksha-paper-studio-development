'use client'

import { FormEvent, useState } from 'react'
import { MessageCircle, RefreshCw, Send } from 'lucide-react'

type Message = { id: string; sender_role: 'student' | 'teacher'; body: string; created_at: string }

export function AssessmentMessages({ assessmentId, role, studentId, initialMessages = [] }: { assessmentId: string; role: 'student' | 'teacher'; studentId?: string; initialMessages?: Message[] }) {
  const [messages, setMessages] = useState(initialMessages)
  const [body, setBody] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  async function refreshMessages() {
    setRefreshing(true)
    try {
      const query = studentId ? `?studentId=${encodeURIComponent(studentId)}` : ''
      const response = await fetch(`/api/assessments/${assessmentId}/messages${query}`, { cache: 'no-store' })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error ?? 'Messages could not be refreshed.')
      setMessages(result.messages ?? [])
    } catch (refreshError) {
      setError(refreshError instanceof Error ? refreshError.message : 'Messages could not be refreshed.')
    } finally {
      setRefreshing(false)
    }
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const content = body.trim()
    if (!content || pending) return
    setPending(true)
    setError('')
    try {
      const response = await fetch(`/api/assessments/${assessmentId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: content, ...(studentId ? { studentId } : {}) }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error ?? 'Message could not be sent.')
      setMessages(current => [...current, result.message])
      setBody('')
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : 'Message could not be sent.')
    } finally {
      setPending(false)
    }
  }

  function formatTimestamp(value: string) {
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return 'Time unavailable'
    return `${date.toISOString().replace('T', ' ').slice(0, 19)} UTC`
  }

  return <section className="assessment-chat" aria-label={role === 'teacher' ? 'Messages with this student' : 'Messages with your teacher'}>
    <div className="assessment-chat-heading"><div><MessageCircle size={16} /><strong>{role === 'student' ? 'Ask your teacher' : 'Student messages'}</strong></div><div className="assessment-chat-tools"><span>{messages.length} messages</span><button className="text-button" type="button" onClick={() => void refreshMessages()} disabled={refreshing} aria-label="Refresh messages"><RefreshCw size={13} />{refreshing ? 'Refreshing…' : 'Refresh'}</button></div></div>
    <div className="assessment-chat-thread" aria-live="polite">{messages.length ? messages.map(message => <article className={`assessment-chat-message ${message.sender_role === role ? 'is-own-message' : ''}`} key={message.id}><span>{message.sender_role === 'teacher' ? 'Teacher' : 'Student'}</span><p>{message.body}</p><time dateTime={message.created_at}>{formatTimestamp(message.created_at)}</time></article>) : <p className="assessment-chat-empty">No messages yet. Send a question if you need help.</p>}</div>
    <form className="assessment-chat-compose" onSubmit={send}><label className="sr-only" htmlFor={`message-${assessmentId}-${studentId ?? 'student'}`}>Write a message</label><textarea id={`message-${assessmentId}-${studentId ?? 'student'}`} value={body} onChange={event => setBody(event.target.value)} maxLength={2000} rows={2} placeholder="Write a message…" required /><button className="primary-button" type="submit" disabled={pending || !body.trim()}>{pending ? 'Sending…' : 'Send'} <Send size={14} /></button></form>
    {error && <p className="form-error" role="alert">{error}</p>}
  </section>
}
