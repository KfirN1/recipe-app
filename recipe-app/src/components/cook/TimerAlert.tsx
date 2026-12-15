import type { CookTimer } from '../../lib/cook/timers'

interface Props {
  timers: CookTimer[]
  onDismiss: (id: string) => void
  onAddMinute: (id: string) => void
}

/** Full-width alert for timers that reached zero. */
export default function TimerAlert({ timers, onDismiss, onAddMinute }: Props) {
  const fired = timers.filter((t) => t.firedAt !== null)
  if (fired.length === 0) return null
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-6" role="alertdialog" aria-label="טיימר הסתיים">
      <div className="flex w-full max-w-sm flex-col gap-4 rounded-3xl bg-white p-6 text-center shadow-2xl">
        <div className="text-6xl" aria-hidden>
          ⏰
        </div>
        {fired.map((t) => (
          <div key={t.id} className="flex flex-col gap-3">
            <p className="text-2xl font-bold">הזמן נגמר!</p>
            <p className="text-lg text-stone-600">
              שלב {t.step} · <bdi>{t.label}</bdi>
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => onDismiss(t.id)}
                className="min-h-14 flex-1 rounded-2xl bg-brand-700 text-xl font-bold text-white"
                autoFocus
              >
                סגור
              </button>
              <button
                onClick={() => onAddMinute(t.id)}
                className="min-h-14 rounded-2xl border-2 border-brand-700 px-4 text-lg font-semibold text-brand-700"
              >
                עוד דקה
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
