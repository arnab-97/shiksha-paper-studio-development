'use client'

import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent } from 'react'
import { FileText, ImageIcon, Mic, MicOff, NotebookPen, Paperclip, Phone, PhoneOff, Send, Volume2, VolumeX, X } from 'lucide-react'
import useSWR from 'swr'
import { BuddyIllustration } from '../pip-mascot-art'
import type { BuddyId } from '../pip-buddies'
import { ChatMarkdown } from './chat-markdown'

type ChatMessage = { id: string; role: 'user' | 'assistant'; content: string; created_at: string }
type ChatHistory = { messages: ChatMessage[]; messagesUsed: number; messageLimit: number }

async function fetchHistory([url]: readonly [string, string]): Promise<ChatHistory> {
  const response = await fetch(url, { cache: 'no-store' })
  if (!response.ok) throw new Error('Could not load chat history.')
  return response.json()
}

type ChatResponse = {
  reply?: string
  messagesUsed?: number
  messageLimit?: number
  error?: string
  limitReached?: boolean
}

type SpeechResultLike = { isFinal: boolean; 0: { transcript: string } }
type SpeechRecognitionLike = {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((event: { results: ArrayLike<SpeechResultLike> }) => void) | null
  onerror: ((event: { error?: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}
type SpeechRecognitionConstructor = new () => SpeechRecognitionLike

const MAX_FILE_SIZE = 10 * 1024 * 1024
const ACCEPTED_FILE_TYPES = 'image/png,image/jpeg,image/webp,application/pdf'

const SUGGESTIONS = [
  "Explain today's Daily Fact",
  "Prep me for tomorrow's Science Sprint",
  'Explain photosynthesis simply',
  'Help me revise fractions',
]

function getSpeechRecognition(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null
  const browserWindow = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor
    webkitSpeechRecognition?: SpeechRecognitionConstructor
  }
  return browserWindow.SpeechRecognition ?? browserWindow.webkitSpeechRecognition ?? null
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

function getSpeechErrorMessage(error: string) {
  if (error === 'not-allowed' || error === 'service-not-allowed') return 'Microphone access is blocked. Allow the microphone for this site in your browser settings, then try again.'
  if (error === 'audio-capture') return 'No microphone was found. Connect a microphone and try again.'
  if (error === 'network') return 'Voice input needs an internet connection. Please try again.'
  if (error === '' || error === 'no-speech' || error === 'aborted') return ''
  return 'Voice input stopped unexpectedly. Please try again.'
}

export function StudentChatClient({ name, buddy, active, tip, aiTip, onReply }: {
  name: string; buddy: BuddyId; active: boolean; tip: string; aiTip: boolean; onReply: (reply: string) => void
}) {
  const id = useId()
  const { data, error: historyError, mutate } = useSWR(['/api/student/chat', id] as const, fetchHistory, {
    revalidateOnFocus: false, revalidateOnReconnect: false, shouldRetryOnError: false,
  })
  const [recent, setRecent] = useState<ChatMessage[]>([])
  const [draft, setDraft] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [usageOverride, setUsageOverride] = useState<number | null>(null)
  const [listening, setListening] = useState(false)
  const [liveMode, setLiveMode] = useState(false)
  const [speakReplies, setSpeakReplies] = useState(false)
  const [voiceSupported, setVoiceSupported] = useState(false)

  const scrollRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)
  const liveModeRef = useRef(false)
  const activeRef = useRef(active)
  const speakingRef = useRef(false)
  const pending = useRef(false)
  const sendRef = useRef<(text: string) => void>(() => {})

  const messageLimit = data?.messageLimit ?? 0
  const messagesUsed = usageOverride ?? data?.messagesUsed ?? 0
  const remaining = Math.max(0, messageLimit - messagesUsed)
  const limitReached = !!data && messagesUsed >= messageLimit
  const blocked = !data || sending || limitReached
  const latestReply = recent.findLast(message => message.role === 'assistant')?.content ?? data?.messages.findLast(message => message.role === 'assistant')?.content

  useEffect(() => {
    if (latestReply) onReply(latestReply.replace(/^[#>*\-]+\s*/gm, '').replace(/[*`]/g, '').replace(/\s+/g, ' ').trim())
  }, [latestReply, onReply])

  useEffect(() => {
    setVoiceSupported(getSpeechRecognition() !== null)
    return () => {
      recognitionRef.current?.abort()
      if ('speechSynthesis' in window) window.speechSynthesis.cancel()
    }
  }, [])

  useEffect(() => {
    activeRef.current = active
    if (active) return
    liveModeRef.current = false
    recognitionRef.current?.abort()
    recognitionRef.current = null
    if (speakingRef.current && 'speechSynthesis' in window) window.speechSynthesis.cancel()
    setLiveMode(false)
    setListening(false)
  }, [active])

  useEffect(() => {
    if (active && scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight
  }, [active, data, recent, sending])

  useEffect(() => {
    sendRef.current = (text: string) => {
      void sendMessage(text)
    }
  })

  function endLiveMode() {
    liveModeRef.current = false
    setLiveMode(false)
    recognitionRef.current?.abort()
    if ('speechSynthesis' in window) window.speechSynthesis.cancel()
  }

  function speak(text: string, onDone?: () => void) {
    if (!activeRef.current || !('speechSynthesis' in window)) {
      onDone?.()
      return
    }
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = navigator.language || 'en-US'
    const finish = () => { speakingRef.current = false; onDone?.() }
    utterance.onend = finish
    utterance.onerror = finish
    speakingRef.current = true
    window.speechSynthesis.speak(utterance)
  }

  function startListening(mode: 'dictate' | 'live') {
    const Recognition = getSpeechRecognition()
    if (!Recognition) return
    recognitionRef.current?.abort()

    const recognition = new Recognition()
    let heardSpeech = false
    let failure = ''
    recognition.lang = navigator.language || 'en-US'
    recognition.continuous = false
    recognition.interimResults = false
    recognition.onresult = event => {
      const transcript = Array.from(event.results).map(result => result[0]?.transcript ?? '').join(' ').trim()
      if (!transcript) return
      heardSpeech = true
      if (mode === 'live') sendRef.current(transcript)
      else setDraft(previous => (previous ? `${previous} ${transcript}` : transcript))
    }
    recognition.onerror = event => {
      failure = event.error ?? ''
      const message = getSpeechErrorMessage(failure)
      if (message) setError(message)
    }
    recognition.onend = () => {
      if (recognitionRef.current !== recognition) return
      setListening(false)
      if (heardSpeech) return
      const canKeepListening = mode === 'live' && liveModeRef.current && (failure === '' || failure === 'no-speech')
      if (canKeepListening) startListening('live')
      else if (mode === 'live') endLiveMode()
    }

    recognitionRef.current = recognition
    setListening(true)
    try {
      recognition.start()
    } catch {
      setListening(false)
      if (mode === 'live') endLiveMode()
    }
  }

  function toggleDictation() {
    if (listening) {
      recognitionRef.current?.stop()
      return
    }
    startListening('dictate')
  }

  function toggleLiveMode() {
    if (liveModeRef.current) {
      endLiveMode()
      return
    }
    liveModeRef.current = true
    setLiveMode(true)
    startListening('live')
  }

  async function sendMessage(text: string) {
    const trimmed = text.trim()
    const attachment = file
    if ((!trimmed && !attachment) || blocked || pending.current || !activeRef.current) return

    pending.current = true
    setSending(true)
    setError('')
    setDraft('')
    setFile(null)
    if (fileInputRef.current) fileInputRef.current.value = ''

    const now = new Date().toISOString()
    const localId = `local-${now}`
    const shownContent = attachment
      ? `${trimmed || 'Please look at my attached file.'}\n[Attached: ${attachment.name}]`
      : trimmed
    setRecent(previous => [...previous, { id: localId, role: 'user', content: shownContent, created_at: now }])

    const rollback = () => {
      setRecent(previous => previous.filter(message => message.id !== localId))
      setDraft(previous => previous || trimmed)
      if (attachment) setFile(attachment)
    }

    const body = new FormData()
    body.append('message', trimmed)
    if (attachment) body.append('file', attachment)

    try {
      const response = await fetch('/api/student/chat', { method: 'POST', body })
      const data = (await response.json().catch(() => ({}))) as ChatResponse
      if (!response.ok) {
        if (data.limitReached) setUsageOverride(data.messagesUsed ?? messageLimit)
        rollback()
        setError(data.error || 'The chatbot could not reply just now. Please try again.')
        endLiveMode()
        return
      }
      if (!data.reply) {
        rollback()
        setError('The chatbot sent an empty reply. Please try again.')
        endLiveMode()
        return
      }

      const reply = data.reply
      setUsageOverride(data.messagesUsed ?? messagesUsed + 1)
      setRecent(previous => [...previous, { id: `reply-${now}`, role: 'assistant', content: reply, created_at: new Date().toISOString() }])

      if (liveModeRef.current) {
        speak(reply, () => {
          if (liveModeRef.current) startListening('live')
        })
      } else if (speakReplies) {
        speak(reply)
      }
    } catch {
      rollback()
      setError('Network trouble. Your message did not reach the chatbot. Please try again.')
      endLiveMode()
    } finally {
      pending.current = false
      setSending(false)
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void sendMessage(draft)
  }

  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    const isComposing = event.nativeEvent.isComposing || event.keyCode === 229
    if (event.key === 'Enter' && !event.shiftKey && !isComposing) {
      event.preventDefault()
      void sendMessage(draft)
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0] ?? null
    if (!selected) return
    if (selected.size > MAX_FILE_SIZE) {
      setError('That file is larger than 10 MB. Attach a smaller file.')
      event.target.value = ''
      return
    }
    setError('')
    setFile(selected)
  }

  const voiceStatus = sending ? 'Thinking' : listening ? 'Listening' : 'Speaking'
  const FileIcon = file?.type.startsWith('image/') ? ImageIcon : FileText

  return (
    <section aria-label="Study buddy chat" className="portal-chat pip-conversation">
      <div className="pip-chat-tools">
        <p role="status">{historyError ? 'Chat unavailable' : !data ? 'Opening chat…' : limitReached ? 'Message limit reached' : `${remaining} of ${messageLimit} messages left`}</p>
        {voiceSupported && <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setSpeakReplies(value => !value)}
            aria-pressed={speakReplies}
            aria-label={speakReplies ? 'Turn off reading replies aloud' : 'Read replies aloud'}
            disabled={!voiceSupported}
            className="flex size-11 items-center justify-center rounded-full border border-border bg-background text-foreground transition-colors hover:bg-muted disabled:opacity-50 aria-pressed:bg-primary aria-pressed:text-primary-foreground"
          >
            {speakReplies ? <Volume2 size={18} aria-hidden="true" /> : <VolumeX size={18} aria-hidden="true" />}
          </button>
          <button
            type="button"
            onClick={toggleLiveMode}
            aria-pressed={liveMode}
            aria-label={liveMode ? 'End live talk' : 'Start live talk'}
            disabled={!liveMode && blocked}
            className="flex h-11 items-center gap-2 rounded-full border border-border bg-background px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50 aria-pressed:bg-destructive aria-pressed:text-white"
          >
            {liveMode ? <PhoneOff size={16} aria-hidden="true" /> : <Phone size={16} aria-hidden="true" />}
            {liveMode ? 'End live' : 'Live talk'}
          </button>
        </div>}
      </div>

      {liveMode && (
        <p className="flex items-center gap-2 rounded-xl bg-muted px-4 py-2 text-sm text-foreground" role="status">
          <span className="size-2 rounded-full bg-primary motion-safe:animate-pulse" aria-hidden="true" />
          Live talk is on. {voiceStatus}… speak your question after the study buddy finishes.
        </p>
      )}

      <div ref={scrollRef} role="log" aria-label="Messages" aria-relevant="additions" tabIndex={0} className="pip-transcript" data-lenis-prevent>
        <div className="pip-transcript-note">
          <span><NotebookPen size={16} aria-hidden="true" />{aiTip ? 'AI study tip' : 'Study note'}</span>
          <p>{tip}</p>
        </div>
        {historyError && <div className="pip-history-error" role="alert"><p>Could not load your conversation.</p><button type="button" onClick={() => void mutate()}>Try again</button></div>}
        {data && !data.messages.length && !recent.length && (
          <div className="pip-chat-welcome">
            <p className="text-pretty">Hi, I&apos;m <strong>{name}</strong>! Ask me a question or bring a tricky homework problem.</p>
            <div className="flex flex-wrap gap-2">
              {SUGGESTIONS.map(suggestion => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => void sendMessage(suggestion)}
                  disabled={blocked}
                  className="rounded-full border border-border bg-card px-4 py-2 text-sm text-card-foreground transition-colors hover:bg-muted disabled:opacity-50"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        )}

        {[...(data?.messages ?? []), ...recent].map(message => {
          const isUser = message.role === 'user'
          return <article key={message.id} className="pip-chat-message" data-role={message.role}>
            {!isUser && <span className="pip-chat-avatar"><BuddyIllustration id={buddy} /></span>}
            <div className="pip-chat-bubble">
              <span className="sr-only">{isUser ? 'You: ' : `${name}: `}</span>
              {isUser ? <p className="whitespace-pre-wrap">{message.content}</p> : <ChatMarkdown content={message.content} />}
              <time dateTime={message.created_at}>{formatTime(message.created_at)}</time>
            </div>
          </article>
        })}
        {sending && <p className="pip-chat-thinking" role="status">{name} is thinking…</p>}
      </div>

      {error && <p className="portal-chat-error rounded-xl px-4 py-2 text-sm" role="alert">{error}</p>}

      <form onSubmit={handleSubmit} className="portal-chat-panel field-chat-composer flex flex-col gap-2 p-2 sm:p-3">
        {file && (
          <div className="flex items-center justify-between gap-2 rounded-full bg-muted px-3 py-1.5 text-sm text-foreground">
            <span className="flex min-w-0 items-center gap-2">
              <FileIcon size={16} aria-hidden="true" className="shrink-0" />
              <span className="truncate">{file.name}</span>
            </span>
            <button type="button" onClick={() => setFile(null)} aria-label={`Remove ${file.name}`} className="flex size-7 shrink-0 items-center justify-center rounded-full hover:bg-background">
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        )}
        <div className="flex items-end gap-2">
          <input ref={fileInputRef} type="file" accept={ACCEPTED_FILE_TYPES} onChange={handleFileChange} className="peer sr-only" id={`${id}-file`} disabled={blocked} />
          <label
            htmlFor={`${id}-file`}
            className="portal-chat-attach flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground peer-disabled:cursor-not-allowed peer-disabled:opacity-50"
          >
            <Paperclip size={18} aria-hidden="true" />
            <span className="sr-only">Attach an image or PDF</span>
          </label>
          <label htmlFor={`${id}-message`} className="sr-only">Message to {name}</label>
          <textarea
            id={`${id}-message`}
            value={draft}
            onChange={event => setDraft(event.target.value)}
            onKeyDown={handleComposerKeyDown}
            rows={1}
            maxLength={1200}
            disabled={blocked}
            placeholder={limitReached ? 'Limit reached' : 'Ask here…'}
            className="portal-chat-input max-h-32 min-h-11 min-w-0 flex-1 resize-none rounded-xl px-2 py-3 text-base sm:px-3 sm:text-sm"
          />
          {voiceSupported && <button
            type="button"
            onClick={toggleDictation}
            disabled={liveMode || blocked}
            aria-pressed={listening && !liveMode}
            aria-label={listening && !liveMode ? 'Stop dictation' : 'Dictate your question'}
            className="flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50 aria-pressed:bg-destructive aria-pressed:text-white"
          >
            {listening && !liveMode ? <MicOff size={18} aria-hidden="true" /> : <Mic size={18} aria-hidden="true" />}
          </button>}
          <button
            type="submit"
            disabled={blocked || (!draft.trim() && !file)}
            aria-label="Send message"
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            <Send size={18} aria-hidden="true" />
          </button>
        </div>
      </form>
    </section>
  )
}
