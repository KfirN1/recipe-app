import { Fragment, type ReactNode } from 'react'
import { formatDuration, type DurationMatch } from '../../lib/cook/durations'

interface Props {
  text: string
  matches: DurationMatch[]
  onStart: (m: DurationMatch) => void
}

/** The step in large text, durations highlighted, with a ⏱ button per duration. */
export default function StepText({ text, matches, onStart }: Props) {
  const parts: ReactNode[] = []
  let pos = 0
  matches.forEach((m, i) => {
    parts.push(<Fragment key={`t${i}`}>{text.slice(pos, m.index)}</Fragment>)
    parts.push(
      <mark key={`m${i}`} className="rounded bg-brand-100 px-1 text-brand-900">
        {m.text}
      </mark>,
    )
    pos = m.index + m.text.length
  })
  parts.push(<Fragment key="end">{text.slice(pos)}</Fragment>)

  return (
    <div className="flex flex-col gap-6">
      <p className="text-2xl leading-relaxed font-medium whitespace-pre-line sm:text-3xl">{parts}</p>
      {matches.length > 0 && (
        <div className="flex flex-wrap gap-3">
          {matches.map((m, i) => (
            <button
              key={i}
              onClick={() => onStart(m)}
              className="min-h-14 rounded-2xl border-2 border-brand-700 bg-white px-5 text-xl font-bold text-brand-700 tabular-nums active:bg-brand-100"
              aria-label={`הפעל טיימר ${m.text}`}
            >
              <span dir="ltr">⏱ {formatDuration(m.seconds)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
