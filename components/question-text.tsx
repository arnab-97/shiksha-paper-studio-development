import { Fragment } from 'react'

export function QuestionText({ text }: { text: string }) {
  const parts = text.split(/(<u>[^<>]+<\/u>)/gi)
  return <span className="whitespace-pre-wrap break-words">{parts.map((part, index) => index % 2 === 1
    ? <u key={index}>{part.slice(3, -4)}</u>
    : <Fragment key={index}>{part}</Fragment>)}</span>
}
