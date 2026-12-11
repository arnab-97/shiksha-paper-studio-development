'use client'

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent } from 'react'
import { Bot, FileText, ImageIcon, Mic, MicOff, Paperclip, Phone, PhoneOff, Send, Sparkles, User, Volume2, VolumeX, X } from 'lucide-react'
import { ChatMarkdown } from './chat-markdown'

type ChatMessage = { id: string; role: 'user' | 'assistant'; content: string; created_at: string }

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
  'Explain photosynthesis simply',
  'Help me revise fractions',
  'Give me a quick study tip',
  'Who created you?',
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

export function StudentChatClient({ initialMessages, initialUsed, messageLimit }: { initialMessages: ChatMessage[]; initialUsed: number; messageLimit: number }) {
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages)
  const [draft, setDraft] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [messagesUsed, setMessagesUsed] = useState(initialUsed)
  const [listening, setListening] = useState(false)
  const [liveMode, setLiveMode] = useState(false)
  const [speakReplies, setSpeakReplies] = useState(false)
  const [voiceSupported, setVoiceSupported] = useState(false)

  const scrollRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)
  const liveModeRef = useRef(false)
  const sendRef = useRef<(text: string) => void>(() => {})

  const remaining = Math.max(0, messageLimit - messagesUsed)
  const limitReached = messagesUsed >= messageLimit

  useEffect(() => {
    setVoiceSupported(getSpeechRecognition() !== null)
    return () => {
      recognitionRef.current?.abort()
      if ('speechSynthesis' in window) window.speechSynthesis.cancel()
    }
  }, [])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, sending])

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
    if (!('speechSynthesis' in window)) {
      onDone?.()
      return
    }
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = navigator.language || 'en-US'
    utterance.onend = () => onDone?.()
    utterance.onerror = () => onDone?.()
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
    if ((!trimmed && !attachment) || sending || limitReached) return

    setSending(true)
    setError('')
    setDraft('')
    setFile(null)
    if (fileInputRef.current) fileInputRef.current.value = ''

    const now = new Date().toISOString()
    const shownContent = attachment
      ? `${trimmed || 'Please look at my attached file.'}\n[Attached: ${attachment.name}]`
      : trimmed
    setMessages(previous => [...previous, { id: `local-${now}`, role: 'user', content: shownContent, created_at: now }])

    const body = new FormData()
    body.append('message', trimmed)
    if (attachment) body.append('file', attachment)

    try {
      const response = await fetch('/api/student/chat', { method: 'POST', body })
      const data = (await response.json()) as ChatResponse
      if (!response.ok) {
        if (data.limitReached) setMessagesUsed(data.messagesUsed ?? messageLimit)
        setError(data.error || 'The chatbot could not reply just now. Please try again.')
        endLiveMode()
        return
      }
      if (!data.reply) {
        setError('The chatbot sent an empty reply. Please try again.')
        endLiveMode()
        return
      }

      const reply = data.reply
      setMessagesUsed(data.messagesUsed ?? messagesUsed + 1)
      setMessages(previous => [...previous, { id: `reply-${now}`, role: 'assistant', content: reply, created_at: new Date().toISOString() }])

      if (liveModeRef.current) {
        speak(reply, () => {
          if (liveModeRef.current) startListening('live')
        })
      } else if (speakReplies) {
        speak(reply)
      }
    } catch {
      setError('Network trouble. Your message did not reach the chatbot. Please try again.')
      endLiveMode()
    } finally {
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
    <section aria-label="Study buddy chat" className="mx-auto flex h-[calc(100dvh-7rem)] min-h-[30rem] w-full max-w-3xl flex-col gap-3">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-3">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Sparkles size={18} aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-balance text-card-foreground">Study buddy</h2>
            <p className="text-sm text-muted-foreground" role="status">
              {limitReached ? `All ${messageLimit} messages for today are used.` : `${remaining} of ${messageLimit} messages left today`}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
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
            disabled={!voiceSupported || limitReached}
            className="flex h-11 items-center gap-2 rounded-full border border-border bg-background px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50 aria-pressed:bg-destructive aria-pressed:text-white"
          >
            {liveMode ? <PhoneOff size={16} aria-hidden="true" /> : <Phone size={16} aria-hidden="true" />}
            {liveMode ? 'End live' : 'Live talk'}
          </button>
        </div>
      </header>

      {!voiceSupported && (
        <p className="rounded-xl bg-muted px-4 py-2 text-sm text-muted-foreground">
          Live talk and voice typing work in Chrome, Edge, or Safari with a microphone. You can still type your questions here.
        </p>
      )}

      {liveMode && (
        <p className="flex items-center gap-2 rounded-xl bg-muted px-4 py-2 text-sm text-foreground" role="status">
          <span className="size-2 rounded-full bg-primary motion-safe:animate-pulse" aria-hidden="true" />
          Live talk is on. {voiceStatus}… speak your question after the study buddy finishes.
        </p>
      )}

      <div ref={scrollRef} aria-live="polite" className="flex flex-1 flex-col gap-4 overflow-y-auto rounded-2xl border border-border bg-background p-4">
        {!messages.length && !sending && (
          <div className="m-auto flex max-w-md flex-col items-center gap-4 text-center">
            <Bot size={36} className="text-primary" aria-hidden="true" />
            <p className="text-pretty text-muted-foreground">Ask a question, attach a page from your homework, or talk to me out loud.</p>
            <div className="flex flex-wrap justify-center gap-2">
              {SUGGESTIONS.map(suggestion => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => void sendMessage(suggestion)}
                  disabled={sending || limitReached}
                  className="rounded-full border border-border bg-card px-4 py-2 text-sm text-card-foreground transition-colors hover:bg-muted disabled:opacity-50"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map(message => {
          const isUser = message.role === 'user'
          return (
            <article key={message.id} className={`flex items-end gap-2 ${isUser ? 'justify-end' : 'justify-start'}`}>
              {!isUser && (
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground" aria-hidden="true">
                  <Bot size={16} />
                </span>
              )}
              <div className={`max-w-[80%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${isUser ? 'rounded-br-sm bg-primary text-primary-foreground' : 'rounded-bl-sm bg-muted text-foreground'}`}>
                {isUser ? <p className="whitespace-pre-wrap text-pretty">{message.content}</p> : <ChatMarkdown content={message.content} />}
                <time dateTime={message.created_at} className={`mt-1 block text-xs ${isUser ? 'text-primary-foreground/80' : 'text-muted-foreground'}`}>
                  {formatTime(message.created_at)}
                </time>
              </div>
              {isUser && (
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-secondary-foreground" aria-hidden="true">
                  <User size={16} />
                </span>
              )}
            </article>
          )
        })}

        {sending && (
          <div className="flex items-end gap-2" role="status">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground" aria-hidden="true">
              <Bot size={16} />
            </span>
            <div className="flex items-center gap-1 rounded-2xl rounded-bl-sm bg-muted px-4 py-3">
              <span className="sr-only">The study buddy is typing</span>
              <span className="size-2 rounded-full bg-muted-foreground motion-safe:animate-bounce" aria-hidden="true" />
              <span className="size-2 rounded-full bg-muted-foreground motion-safe:animate-bounce [animation-delay:150ms]" aria-hidden="true" />
              <span className="size-2 rounded-full bg-muted-foreground motion-safe:animate-bounce [animation-delay:300ms]" aria-hidden="true" />
            </div>
          </div>
        )}
      </div>

      {error && <p className="rounded-xl bg-destructive/10 px-4 py-2 text-sm text-destructive" role="alert">{error}</p>}

      <form onSubmit={handleSubmit} className="flex flex-col gap-2 rounded-2xl border border-border bg-card p-3">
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
          <input ref={fileInputRef} type="file" accept={ACCEPTED_FILE_TYPES} onChange={handleFileChange} className="sr-only" id="chat-file-input" disabled={sending || limitReached} />
          <label
            htmlFor="chat-file-input"
            className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50"
          >
            <Paperclip size={18} aria-hidden="true" />
            <span className="sr-only">Attach an image or PDF</span>
          </label>
          <label htmlFor="chat-message-input" className="sr-only">Message to the study buddy</label>
          <textarea
            id="chat-message-input"
            value={draft}
            onChange={event => setDraft(event.target.value)}
            onKeyDown={handleComposerKeyDown}
            rows={1}
            maxLength={1200}
            disabled={sending || limitReached}
            placeholder={limitReached ? 'Come back when your messages reset' : 'Ask anything or attach your homework…'}
            className="max-h-32 min-h-11 flex-1 resize-none rounded-xl bg-background px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-60"
          />
          <button
            type="button"
            onClick={toggleDictation}
            disabled={!voiceSupported || liveMode || sending || limitReached}
            aria-pressed={listening && !liveMode}
            aria-label={listening && !liveMode ? 'Stop dictation' : 'Dictate your question'}
            className="flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50 aria-pressed:bg-destructive aria-pressed:text-white"
          >
            {listening && !liveMode ? <MicOff size={18} aria-hidden="true" /> : <Mic size={18} aria-hidden="true" />}
          </button>
          <button
            type="submit"
            disabled={sending || limitReached || (!draft.trim() && !file)}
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
