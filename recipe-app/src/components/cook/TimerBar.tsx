import { formatDuration } from '../../lib/cook/durations'
import { remainingSec, sortTimers, type CookTimer } from '../../lib/cook/timers'

interface Props {
  timers: CookTimer[]
  now: number
  onCancel: (id: string) => void
  onAddMinute: (id: string) => void
}

/** Running timers, sticky under the header. Survives step changes because it lives in the page. */
export default function TimerBar({ timers, now, onCancel, onAddMinute }: Props) {
  if (timers.length === 0) return null
  return (
    <div className="sticky top-0 z-10 flex gap-2 overflow-x-auto bg-brand-50/95 px-4 py-2 backdrop-blur" aria-label="טיימרים">
      {sortTimers(timers).map((t) => {
        const left = remainingSec(t, now)
        const done = t.firedAt !== null
        return (
          <div
            key={t.id}
            className={`flex shrink-0 items-center gap-1 rounded-2xl ps-3 shadow-sm ${done ? 'animate-pulse bg-red-600 text-white' : 'bg-white'}`}
          >
            <div className="flex flex-col py-1 leading-tight">
              <span className="text-xl font-bold tabular-nums" dir="ltr">
                {done ? '0:00' : formatDuration(left)}
              </span>
              <span className={`text-xs ${done ? 'text-red-100' : 'text-stone-500'}`}>שלב {t.step}</span>
            </div>
            <button
              onClick={() => onAddMinute(t.id)}
              className="min-h-11 min-w-11 px-1 text-sm font-semibold"
              aria-label="הוסף דקה"
            >
              <span dir="ltr">+1</span>
            </button>
            <button onClick={() => onCancel(t.id)} className="min-h-11 min-w-11 text-lg" aria-label="בטל טיימר">
              ✕
            </button>
          </div>
        )
      })}
    </div>
  )
}
