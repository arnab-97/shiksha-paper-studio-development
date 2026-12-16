import { sleep } from 'workflow'
import { closeDraft, draftChunk, executeImage, openVersionedDraft, prepareDraft, settleVersionedDraft, writeVersionedDraft } from '@/lib/storybook-ai'

async function beginVersionedDraft(id: string, book: string, student: string, attempt: number) {
  'use step'
  return openVersionedDraft(id, book, student, attempt)
}
beginVersionedDraft.maxRetries = 0

async function advanceVersionedDraft(id: string, book: string, student: string, attempt: number, backsOff: boolean) {
  'use step'
  return writeVersionedDraft(id, book, student, attempt, backsOff)
}
advanceVersionedDraft.maxRetries = 0

async function closeVersionedDraft(id: string, book: string, student: string, attempt: number) {
  'use step'
  await settleVersionedDraft(id, book, student, attempt)
}

export async function runVersionedStorybookDraft(id: string, book: string, student: string, attempt: number) {
  'use workflow'
  if (!(await beginVersionedDraft(id, book, student, attempt))) return
  let waits = 0
  try {
    for (let operation = 0; operation < 42; operation++) {
      const result = await advanceVersionedDraft(id, book, student, attempt, waits < 2)
      if (result.next === 'stop') break
      if (result.next === 'wait') { waits++; await sleep(result.delay ?? 3000) }
    }
  } finally { await closeVersionedDraft(id, book, student, attempt) }
}

async function makeImage(id: string, book: string, student: string) {
  'use step'
  await executeImage(id, book, student)
}
makeImage.maxRetries = 0

async function beginDraft(id: string, book: string, student: string) {
  'use step'
  return prepareDraft(id, book, student)
}
beginDraft.maxRetries = 0

async function makeGroup(id: string, book: string, student: string, index: number) {
  'use step'
  return draftChunk(id, book, student, index)
}
makeGroup.maxRetries = 0

async function settleDraft(id: string, book: string, student: string) {
  'use step'
  await closeDraft(id, book, student)
}

export async function runStorybookJob(id: string, book: string, student: string, kind: 'draft' | 'image') {
  'use workflow'
  if (kind === 'image') { await makeImage(id, book, student); return }
  const length = await beginDraft(id, book, student)
  if (!length) return
  try {
    for (let index = 0; index < length; index++) {
      if (!(await makeGroup(id, book, student, index))) break
    }
  } finally { await settleDraft(id, book, student) }
}
