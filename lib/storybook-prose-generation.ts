import { appendProse, boundProse, countProseWords, hasProseEnding, isLineBasedProse, lastProseBreak, MAX_PROSE_CHARS, proseRanges, type ProseBrief, type ProseReason } from './storybook-prose-format'

type ProseFinish = 'stop' | 'limit' | 'interrupted' | 'safety'
type Review = { allowed: boolean; complete: boolean; faithful: boolean; corrections?: string[] }
type Outcome = { text: string; reason: ProseReason | null }
type Writer = {
  brief: ProseBrief
  saved: string
  deadline: number
  signal: AbortSignal
  protect: (text: string) => void
  write: (from: string, repair: boolean, append: (delta: string) => Promise<boolean>, corrections: string[]) => Promise<ProseFinish>
  review: (text: string, final: boolean) => Promise<Review>
  checkpoint: (text: string) => Promise<void>
  preview?: (text: string) => void
  phase: (phase: 'writing' | 'checking') => void
  classify: (error: unknown) => ProseReason
}

function safePartial(text: string, saved: string, max: number, lineBased: boolean) {
  const bounded = boundProse(text.slice(0, MAX_PROSE_CHARS - 512), max).text
  if (!bounded.startsWith(saved) || bounded.length <= saved.length) return saved
  const boundary = lastProseBreak(bounded, saved.length, lineBased)
  return boundary > saved.length && bounded.slice(saved.length, boundary).trim() ? bounded.slice(0, boundary) : saved
}

export async function writeCheckedProse(writer: Writer): Promise<Outcome> {
  const [min, max] = proseRanges[writer.brief.range]
  const lineBased = isLineBasedProse(writer.brief.format)
  const reserve = Math.max(12, Math.min(45, Math.floor(max / 10)))
  const partial = (text: string) => safePartial(text, committed, max - reserve, lineBased)
  let committed = writer.saved
  let safePreview = writer.saved
  let checkpoints = 0
  let corrections: string[] = []

  async function generate(repair = false): Promise<Outcome> {
    writer.phase('writing')
    const base = committed
    let raw = ''
    let candidate = base
    let finish: ProseFinish = 'interrupted'
    let failure: ProseReason | null = null
    let refused = false
    let previewAllowed = !repair && !!writer.preview
    let previewChecks = 0
    let checkedWords = countProseWords(base)
    let pendingPreview: Promise<void> | undefined
    function queuePreview(count: number) {
      const stride = previewChecks ? Math.max(18, Math.ceil(max / 5)) : 10
      if (!previewAllowed || pendingPreview || previewChecks >= 5 || count - checkedWords < stride || Date.now() >= writer.deadline - 12_000 || writer.signal.aborted) return
      const boundary = lastProseBreak(candidate, base.length, lineBased)
      const passage = candidate.slice(0, boundary)
      const words = countProseWords(passage)
      if (words - checkedWords < stride) return
      checkedWords = words
      previewChecks++
      pendingPreview = (async () => {
        try {
          const verdict = await writer.review(passage, false)
          if (!verdict.allowed) refused = true
          else if (previewAllowed && !writer.signal.aborted) {
            safePreview = passage
            writer.preview?.(passage)
          }
        } catch { /* A preview is optional; failed checks never reveal text. */ }
      })()
      void pendingPreview.then(() => { pendingPreview = undefined })
    }
    try {
      finish = await writer.write(base, repair, async delta => {
        if (refused) return true
        raw += delta
        const next = boundProse(appendProse(base, raw), max)
        writer.protect(next.text)
        candidate = next.text.startsWith(committed) ? next.text : committed
        if (next.limited || raw.length >= 32_000) return true
        const count = countProseWords(candidate)
        if (!repair && checkpoints < 2 && count >= (checkpoints === 0 ? 210 : 700) && Date.now() < writer.deadline - 25_000) {
          const text = partial(candidate)
          if (countProseWords(text) - countProseWords(committed) >= 100) {
            await pendingPreview
            if (refused) return true
            const verdict = await writer.review(text, false)
            if (!verdict.allowed) { refused = true; return true }
            safePreview = text
            await writer.checkpoint(text)
            committed = text
            checkedWords = Math.max(checkedWords, countProseWords(text))
            checkpoints++
            return false
          }
        }
        queuePreview(count)
        return false
      }, corrections)
    } catch (error) { failure = writer.classify(error) }
    if (finish === 'safety' || failure === 'safety' || writer.signal.aborted) previewAllowed = false
    if (previewAllowed) await pendingPreview
    previewAllowed = false
    if (refused || finish === 'safety' || failure === 'safety') return { text: committed, reason: 'safety' }
    if (candidate === committed || writer.signal.aborted) return { text: committed, reason: failure ?? (committed ? 'paused' : 'empty') }
    writer.phase('checking')
    try {
      const count = countProseWords(candidate)
      const finished = finish === 'stop' && !failure
      const verdict = await writer.review(candidate, finished)
      if (!verdict.allowed) return { text: committed, reason: 'safety' }
      corrections = finished ? (verdict.corrections ?? []).filter(note => {
        try { writer.protect(note); return true } catch { return false }
      }) : []
      if (finished && count >= min && count <= max && hasProseEnding(candidate, writer.brief.format) && verdict.complete && verdict.faithful) return { text: candidate, reason: null }
      const usable = finished && count <= max - reserve && candidate.length < MAX_PROSE_CHARS - 512 ? candidate : partial(candidate)
      return { text: usable, reason: failure ?? (finished ? count < min ? 'short' : 'unfinished' : finish === 'limit' ? 'unfinished' : 'paused') }
    } catch (error) {
      const reason = writer.classify(error)
      return { text: reason === 'safety' ? committed : safePreview.length > committed.length ? safePreview : committed, reason }
    }
  }

  const result = await generate()
  if ((result.reason === 'short' || result.reason === 'unfinished') && Date.now() < writer.deadline - 26_000 && !writer.signal.aborted) {
    const repair = await generate(true)
    if (repair.reason === null || repair.reason === 'safety' && !result.text) return repair
  }
  return result
}
