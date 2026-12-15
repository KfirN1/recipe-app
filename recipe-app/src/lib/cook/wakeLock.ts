// Keeps the screen on while cooking. Re-acquires the lock when the tab becomes visible again
// (browsers release it automatically when the page is hidden).
import { useEffect, useState } from 'react'

export type WakeLockStatus = 'pending' | 'active' | 'unsupported' | 'failed'

export function useWakeLock(enabled = true): WakeLockStatus {
  const supported = typeof navigator !== 'undefined' && 'wakeLock' in navigator
  const [status, setStatus] = useState<WakeLockStatus>(supported ? 'pending' : 'unsupported')

  useEffect(() => {
    if (!enabled || !supported) return
    let lock: WakeLockSentinel | null = null
    let disposed = false

    async function acquire() {
      if (disposed || document.visibilityState !== 'visible' || (lock && !lock.released)) return
      try {
        const l = await navigator.wakeLock.request('screen')
        if (disposed) {
          l.release().catch(() => {})
          return
        }
        lock = l
        setStatus('active')
      } catch {
        // e.g. battery saver, or not allowed in this context
        setStatus('failed')
      }
    }

    const onVisible = () => {
      if (document.visibilityState === 'visible') acquire()
    }
    acquire()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      disposed = true
      document.removeEventListener('visibilitychange', onVisible)
      lock?.release().catch(() => {})
      lock = null
    }
  }, [enabled, supported])

  return status
}
