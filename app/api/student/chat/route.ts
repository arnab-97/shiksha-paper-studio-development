import { NextResponse } from 'next/server'
import { MODEL_IDS, nvidiaChat } from '@/lib/ai/nvidia'
import { createAdminClient } from '@/lib/supabase/admin'
import { getStudentSession } from '@/lib/student-session'
import {
  CHAT_DAILY_LIMIT,
  CHAT_MAX_INPUT_CHARS,
  CHAT_MAX_REPLY_CHARS,
  CHAT_WINDOW_MS,
  assistantAliasFor,
  buildAssistantInstructions,
  redactRealName,
} from '@/lib/student-chat'

type ChatRow = {
  id: string
  role: 'user' | 'assistant'
  content: string
  created_at: string
}

async function loadActiveStudent(studentId: string) {
  const { data } = await createAdminClient()
    .from('students')
    .select('id, full_name, is_active')
    .eq('id', studentId)
    .maybeSingle()
  return data?.is_active ? data : null
}

async function loadRecentMessages(studentId: string) {
  const since = new Date(Date.now() - CHAT_WINDOW_MS).toISOString()
  const { data, error } = await createAdminClient()
    .from('student_chat_messages')
    .select('id, role, content, created_at')
    .eq('student_id', studentId)
    .gte('created_at', since)
    .order('created_at', { ascending: true })
    .limit(200)
  if (error) throw error
  return (data ?? []) as ChatRow[]
}

function quotaFor(rows: ChatRow[]) {
  const userRows = rows.filter(row => row.role === 'user')
  const remaining = Math.max(0, CHAT_DAILY_LIMIT - userRows.length)
  const oldest = userRows[0]
  const resetsAt =
    remaining === 0 && oldest
      ? new Date(new Date(oldest.created_at).getTime() + CHAT_WINDOW_MS).toISOString()
      : null
  return { remaining, resetsAt }
}

function publicMessage({ id, role, content }: ChatRow) {
  return { id, role, content }
}

export async function GET() {
  const session = await getStudentSession()
  if (!session) return NextResponse.json({ error: 'Sign in to use the assistant.' }, { status: 401 })

  const student = await loadActiveStudent(session.studentId)
  if (!student) return NextResponse.json({ error: 'This account is not available.' }, { status: 403 })

  const rows = await loadRecentMessages(session.studentId)
  return NextResponse.json({
    alias: assistantAliasFor(session.studentId),
    messages: rows.map(publicMessage),
    ...quotaFor(rows),
  })
}

export async function POST(request: Request) {
  const session = await getStudentSession()
  if (!session) return NextResponse.json({ error: 'Sign in to use the assistant.' }, { status: 401 })

  const body = await request.json().catch(() => null)
  const message = typeof body?.message === 'string' ? body.message.trim() : ''
  if (!message || message.length > CHAT_MAX_INPUT_CHARS) {
    return NextResponse.json(
      { error: `Write a message between 1 and ${CHAT_MAX_INPUT_CHARS} characters.` },
      { status: 400 },
    )
  }

  const student = await loadActiveStudent(session.studentId)
  if (!student) return NextResponse.json({ error: 'This account is not available.' }, { status: 403 })

  const admin = createAdminClient()
  const { data: inserted, error: insertError } = await admin
    .from('student_chat_messages')
    .insert({ student_id: session.studentId, role: 'user', content: message })
    .select('id')
    .single()
  if (insertError || !inserted) {
    return NextResponse.json({ error: 'Your message could not be saved. Please try again.' }, { status: 500 })
  }

  const rows = await loadRecentMessages(session.studentId)
  const userMessageCount = rows.filter(row => row.role === 'user').length
  if (userMessageCount > CHAT_DAILY_LIMIT) {
    await admin.from('student_chat_messages').delete().eq('id', inserted.id)
    const withoutNewMessage = rows.filter(row => row.id !== inserted.id)
    return NextResponse.json(
      {
        error: `You have used all ${CHAT_DAILY_LIMIT} messages for this 24-hour period.`,
        ...quotaFor(withoutNewMessage),
      },
      { status: 429 },
    )
  }

  const alias = assistantAliasFor(session.studentId)
  let reply: string
  try {
    reply = (
      await nvidiaChat({
        model: MODEL_IDS.generation,
        messages: [
          { role: 'system', content: buildAssistantInstructions(alias) },
          ...rows.map(row => ({ role: row.role, content: row.content })),
        ],
        maxTokens: 800,
      })
    ).trim()
  } catch {
    await admin.from('student_chat_messages').delete().eq('id', inserted.id)
    return NextResponse.json(
      { error: 'The assistant is unavailable right now. Your message was not counted, so please try again.' },
      { status: 502 },
    )
  }

  const safeReply = redactRealName(reply || 'I could not come up with an answer. Could you rephrase your question?', student.full_name, alias)
    .slice(0, CHAT_MAX_REPLY_CHARS)

  const { data: savedReply, error: replyError } = await admin
    .from('student_chat_messages')
    .insert({ student_id: session.studentId, role: 'assistant', content: safeReply })
    .select('id, role, content, created_at')
    .single()
  if (replyError || !savedReply) {
    return NextResponse.json({ error: 'The reply could not be saved. Please try again.' }, { status: 500 })
  }

  const updatedRows = [...rows, savedReply as ChatRow]
  return NextResponse.json({
    message: publicMessage(savedReply as ChatRow),
    ...quotaFor(updatedRows),
  })
}
