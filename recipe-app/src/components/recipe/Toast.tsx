// Track B. A tiny toast: const { toast, show } = useToast(); ... {toast}
import { useCallback, useEffect, useRef, useState } from 'react'

export function useToast(ms = 2600) {
  const [msg, setMsg] = useState<{ text: string; error: boolean } | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const show = useCallback(
    (text: string, opts: { error?: boolean } = {}) => {
      window.clearTimeout(timer.current)
      setMsg({ text, error: !!opts.error })
      timer.current = window.setTimeout(() => setMsg(null), opts.error ? ms * 2 : ms)
    },
    [ms],
  )
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const toast = (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 z-50 flex justify-center px-4"
      style={{ bottom: 'calc(5.5rem + env(safe-area-inset-bottom))' }}
    >
      {msg && (
        <div
          className={`rounded-full px-5 py-3 text-sm font-medium text-white shadow-lg ${msg.error ? 'bg-red-700' : 'bg-stone-900/90'}`}
        >
          {msg.text}
        </div>
      )}
    </div>
  )
  return { toast, show }
}
