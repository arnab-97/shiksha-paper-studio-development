import { createGoogle } from '@ai-sdk/google'
import { generateText, Output } from 'ai'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { resolveStudentGeminiKey } from '@/lib/ai/student-gemini'
import { currentStudentDay } from '@/lib/student-characters'
import { fallbackPipTips, generalPipTips, getPipSignals, pipTipsSchema, validPipTips } from '@/lib/student-pip'
import { getStudentSession } from '@/lib/student-session'
import { createAdminClient } from '@/lib/supabase/admin'

const headers = { 'Cache-Control': 'private, no-store' }
const dayMs = 86_400_000
const safetySettings = ['HARASSMENT', 'HATE_SPEECH', 'SEXUALLY_EXPLICIT', 'DANGEROUS_CONTENT'].map(category => ({
  category: `HARM_CATEGORY_${category}`,
  threshold: 'BLOCK_LOW_AND_ABOVE',
}))

function tipsResponse(tips: string[], source: 'ai' | 'fallback') {
  return NextResponse.json({ tips, source }, { headers })
}

const resultPaperSchema = z.object({ paper: z.object({ total_marks: z.coerce.number() }) })

export async function POST(request: Request) {
  const fetchSite = request.headers.get('Sec-Fetch-Site')
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') {
    return NextResponse.json({ error: 'Pip tips must be requested from the student portal.' }, { status: 403, headers })
  }
  const session = await getStudentSession()
  if (!session) return NextResponse.json({ error: 'Student sign-in required.' }, { status: 401, headers })

  const admin = createAdminClient()
  const { data: student, error: studentError } = await admin.from('students')
    .select('id,owner_id,is_active').eq('id', session.studentId).maybeSingle()
  if (studentError) return NextResponse.json({ error: 'Student account could not be verified.' }, { status: 503, headers })
  if (!student?.is_active) return NextResponse.json({ error: 'Student account is not active.' }, { status: 403, headers })

  const now = Date.now()
  const recent = new Date(now - 14 * dayMs).toISOString()
  const [result, submission, practice] = await Promise.all([
    admin.from('student_attempts')
      .select('score,assessment:assessments!inner(paper:question_papers!inner(total_marks))')
      .eq('student_id', student.id).eq('status', 'evaluated').not('score', 'is', null)
      .eq('assessment.owner_id', student.owner_id).eq('assessment.results_released', true)
      .eq('assessment.paper.owner_id', student.owner_id)
      .gte('submitted_at', new Date(now - 90 * dayMs).toISOString())
      .order('submitted_at', { ascending: false }).order('id').limit(1).maybeSingle(),
    admin.from('student_attempts').select('id,assessment:assessments!inner()')
      .eq('student_id', student.id).eq('assessment.owner_id', student.owner_id)
      .in('status', ['submitted', 'evaluated']).gte('submitted_at', recent).limit(1),
    admin.from('practice_sets').select('id,attempt:student_attempts!inner(assessment:assessments!inner())')
      .eq('student_id', student.id).eq('owner_id', student.owner_id)
      .eq('attempt.student_id', student.id).eq('attempt.status', 'evaluated')
      .eq('attempt.assessment.owner_id', student.owner_id).eq('attempt.assessment.results_released', true)
      .gte('completed_at', recent).limit(2),
  ])
  if (result.error || submission.error || practice.error) return tipsResponse(generalPipTips, 'fallback')

  const score = result.data?.score
  const assessment = resultPaperSchema.safeParse(result.data?.assessment)
  const signals = getPipSignals(score == null ? null : Number(score), assessment.data?.paper.total_marks ?? null, !!submission.data?.length, practice.data?.length ?? 0)
  const fallback = fallbackPipTips(signals)
  const day = currentStudentDay()
  const profileKey = JSON.stringify([1, day, signals])
  const { data: cached, error: cacheError } = await admin.from('student_pip_tips').select('profile_key,tips')
    .eq('student_id', student.id).eq('owner_id', student.owner_id).maybeSingle()
  const savedTips = cached?.profile_key === profileKey ? validPipTips(cached.tips) : null
  if (savedTips) return tipsResponse(savedTips, 'ai')
  if (cacheError) return tipsResponse(fallback, 'fallback')

  try {
    const apiKey = await resolveStudentGeminiKey(admin, student.owner_id)
    if (!apiKey || request.signal.aborted) return tipsResponse(fallback, 'fallback')
    const { data: claimId, error: claimError } = await admin.rpc('claim_student_pip_tips', {
      p_student: student.id, p_owner: student.owner_id, p_profile_key: profileKey,
    })
    if (claimError || typeof claimId !== 'string') return tipsResponse(fallback, 'fallback')

    const google = createGoogle({ apiKey })
    const angle = ['curiosity', 'small steps', 'creative thinking', 'steady practice'][Number(day.slice(-2)) % 4]
    const { output } = await generateText({
      model: google('gemini-3.5-flash-lite'),
      output: Output.object({ schema: z.object({ tips: pipTipsSchema }) }),
      system: [
        'You are Pip, a friendly fox who writes short, encouraging study tips for school students.',
        'Write four distinct standalone tips (one or two short sentences each) in plain English, without greeting, numbering, links, emojis, markup, or a Pip says prefix.',
        'Make each suggestion specific and doable. Use the result signal to choose a suitable level of challenge; use recorded practice or submissions to encourage the next step.',
        'Do not mention marks, confidence ratings, tracking, records, or how the tips were personalized. Do not invent results, effort, habits, subjects, emotions, or missing work. No activity recorded is not evidence of inactivity.',
        'Never judge the student, compare them to others, or give disciplinary advice. If the result is not available, offer general ideas and do not imply that a report exists.',
      ].join(' '),
      prompt: JSON.stringify({ ...signals, creativeAngle: angle }),
      maxOutputTokens: 500,
      maxRetries: 0,
      timeout: 8_000,
      abortSignal: request.signal,
      providerOptions: { google: { safetySettings, thinkingConfig: { thinkingLevel: 'minimal' } } },
    })
    const tips = validPipTips(output.tips)
    if (!tips) return tipsResponse(fallback, 'fallback')

    const { data: currentStudent, error: currentError } = await admin.from('students').select('id')
      .eq('id', student.id).eq('owner_id', student.owner_id).eq('is_active', true).maybeSingle()
    if (currentError) return NextResponse.json({ error: 'Student account could not be verified.' }, { status: 503, headers })
    if (!currentStudent) return NextResponse.json({ error: 'Student account is no longer available.' }, { status: 403, headers })

    const { data: saved, error: saveError } = await admin.from('student_pip_tips').update({ profile_key: profileKey, tips })
      .eq('student_id', student.id).eq('owner_id', student.owner_id).eq('claim_id', claimId).select('student_id').maybeSingle()
    if (saveError || !saved) return tipsResponse(fallback, 'fallback')
    return tipsResponse(tips, 'ai')
  } catch {
    return tipsResponse(fallback, 'fallback')
  }
}
