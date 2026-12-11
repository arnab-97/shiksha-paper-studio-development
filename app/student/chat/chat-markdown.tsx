import { Fragment, type ReactNode } from 'react'

type Block =
  | { type: 'heading'; text: string }
  | { type: 'paragraph'; lines: string[] }
  | { type: 'list'; ordered: boolean; start: number; items: string[] }

const HEADING_PATTERN = /^\s{0,3}#{1,6}\s+(.*)$/
const BULLET_PATTERN = /^\s*[-*•]\s+(.*)$/
const NUMBERED_PATTERN = /^\s*(\d+)[.)]\s+(.*)$/
const INLINE_PATTERN = /(\*\*[^*\n]+\*\*|`[^`\n]+`|\*[^*\n]+\*)/

function parseBlocks(source: string): Block[] {
  const blocks: Block[] = []
  let continuesBlock = false

  for (const line of source.split('\n')) {
    if (!line.trim()) {
      continuesBlock = false
      continue
    }

    const heading = HEADING_PATTERN.exec(line)
    const bullet = BULLET_PATTERN.exec(line)
    const numbered = NUMBERED_PATTERN.exec(line)
    const last = blocks[blocks.length - 1]

    if (heading) {
      blocks.push({ type: 'heading', text: heading[1] })
      continuesBlock = false
    } else if (bullet) {
      if (continuesBlock && last?.type === 'list' && !last.ordered) last.items.push(bullet[1])
      else blocks.push({ type: 'list', ordered: false, start: 1, items: [bullet[1]] })
      continuesBlock = true
    } else if (numbered) {
      if (continuesBlock && last?.type === 'list' && last.ordered) last.items.push(numbered[2])
      else blocks.push({ type: 'list', ordered: true, start: Number(numbered[1]), items: [numbered[2]] })
      continuesBlock = true
    } else {
      if (continuesBlock && last?.type === 'paragraph') last.lines.push(line.trim())
      else blocks.push({ type: 'paragraph', lines: [line.trim()] })
      continuesBlock = true
    }
  }

  return blocks
}

function renderInline(text: string): ReactNode[] {
  return text.split(INLINE_PATTERN).map((part, index) => {
    // split() places matched markup at odd indexes; even indexes are plain text.
    if (index % 2 === 0) return part
    if (part.startsWith('**')) {
      return <strong key={index} className="font-semibold">{part.slice(2, -2)}</strong>
    }
    if (part.startsWith('`')) {
      return <code key={index} className="rounded bg-background px-1 py-0.5 font-mono text-[0.9em]">{part.slice(1, -1)}</code>
    }
    return <em key={index}>{part.slice(1, -1)}</em>
  })
}

function ListItems({ items }: { items: string[] }) {
  return items.map((item, index) => <li key={index}>{renderInline(item)}</li>)
}

export function ChatMarkdown({ content }: { content: string }) {
  return (
    <div className="flex flex-col gap-2">
      {parseBlocks(content).map((block, index) => {
        if (block.type === 'heading') {
          return <p key={index} className="font-semibold text-pretty">{renderInline(block.text)}</p>
        }
        if (block.type === 'list' && block.ordered) {
          return (
            <ol key={index} start={block.start} className="list-decimal space-y-1 pl-5">
              <ListItems items={block.items} />
            </ol>
          )
        }
        if (block.type === 'list') {
          return (
            <ul key={index} className="list-disc space-y-1 pl-5">
              <ListItems items={block.items} />
            </ul>
          )
        }
        return (
          <p key={index} className="text-pretty">
            {block.lines.map((line, lineIndex) => (
              <Fragment key={lineIndex}>
                {lineIndex > 0 && <br />}
                {renderInline(line)}
              </Fragment>
            ))}
          </p>
        )
      })}
    </div>
  )
}
