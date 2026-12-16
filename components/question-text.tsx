import { Fragment } from 'react'
import { questionRuns } from '@/lib/question-format'

export function QuestionText({ text }: { text: string }) {
  return <span className="whitespace-pre-wrap break-words">{questionRuns(text).map((part, index) => part.underline
    ? <u key={index}>{part.text}</u>
    : <Fragment key={index}>{part.text}</Fragment>)}</span>
}
