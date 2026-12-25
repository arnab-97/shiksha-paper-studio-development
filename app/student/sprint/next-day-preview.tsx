import { CalendarDays, Sunrise } from 'lucide-react'
import type { SprintNextPreview } from './sprint-types'

const dayFormat = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })

export function NextDayPreview({ preview }: { preview: SprintNextPreview }) {
  return <section className="sprint-preview" aria-labelledby="next-day-preview-heading">
    <p className="sprint-preview-kicker"><Sunrise size={16} aria-hidden="true" /> Tomorrow&apos;s Preview</p>
    <h2 id="next-day-preview-heading">{preview.subject}</h2>
    <p className="sprint-preview-topic">{preview.topic}</p>
    <p className="sprint-preview-date"><CalendarDays size={15} aria-hidden="true" /> <time dateTime={preview.date}>{dayFormat.format(new Date(`${preview.date}T00:00:00Z`))}</time></p>
  </section>
}
