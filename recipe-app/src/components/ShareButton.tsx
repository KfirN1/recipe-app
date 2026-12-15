import { useEffect, useRef, useState } from 'react'
import { createShare, getActiveShare, revokeShare, shareLink } from '../lib/api/share'

// Track A owns this file. Track B places <ShareButton recipeId=... /> in RecipeView.

type Status = 'idle' | 'working'

export default function ShareButton({ recipeId }: { recipeId: string }) {
  const [token, setToken] = useState<string | null>(null)
  const [status, setStatus] = useState<Status>('idle')
  const [toast, setToast] = useState<string | null>(null)
  const toastTimer = useRef<number | undefined>(undefined)

  // Know about an existing link up front, so a tap can open the share sheet right away
  // (iOS only allows navigator.share directly inside the tap, not after a slow network call).
  useEffect(() => {
    let cancelled = false
    getActiveShare(recipeId)
      .then((s) => !cancelled && setToken(s?.token ?? null))
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [recipeId])

  useEffect(() => () => window.clearTimeout(toastTimer.current), [])

  function showToast(text: string) {
    setToast(text)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 3500)
  }

  async function deliver(link: string) {
    if (navigator.share) {
      try {
        await navigator.share({ title: 'מתכון', text: 'שיתפו איתך מתכון:', url: link })
        return
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return // user closed the sheet
        // NotAllowedError (activation expired) and others: fall through to the clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(link)
      showToast('הקישור הועתק. אפשר להדביק אותו בוואטסאפ או בכל מקום אחר.')
    } catch {
      showToast('הקישור מוכן. לחצו שוב על "שתף".')
    }
  }

  async function onShare() {
    if (status === 'working') return
    if (token) {
      await deliver(shareLink(token))
      return
    }
    setStatus('working')
    try {
      const share = await createShare(recipeId)
      setToken(share.token)
      await deliver(shareLink(share.token))
    } catch {
      showToast('לא הצלחנו ליצור קישור. בדקו את החיבור ונסו שוב.')
    } finally {
      setStatus('idle')
    }
  }

  async function onRevoke() {
    if (!token || status === 'working') return
    if (!window.confirm('לבטל את השיתוף? מי שקיבל את הקישור לא יוכל לפתוח אותו יותר. עותקים שכבר נשמרו יישארו אצלם.')) return
    setStatus('working')
    try {
      await revokeShare(token)
      setToken(null)
      showToast('השיתוף בוטל.')
    } catch {
      showToast('לא הצלחנו לבטל את השיתוף. נסו שוב.')
    } finally {
      setStatus('idle')
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={onShare}
        disabled={status === 'working'}
        className="min-h-11 rounded-full bg-brand-700 px-5 text-sm font-semibold text-white active:bg-brand-900 disabled:opacity-60"
      >
        {status === 'working' ? 'רגע…' : 'שתף'}
      </button>
      {token && (
        <button
          type="button"
          onClick={onRevoke}
          disabled={status === 'working'}
          className="min-h-11 rounded-full border border-stone-300 px-4 text-sm text-stone-600 active:bg-stone-100 disabled:opacity-60"
        >
          בטל שיתוף
        </button>
      )}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-x-4 z-50 mx-auto max-w-md rounded-xl bg-stone-900/95 px-4 py-3 text-center text-sm text-white shadow-lg"
          style={{ bottom: 'calc(5.5rem + env(safe-area-inset-bottom))' }}
        >
          {toast}
        </div>
      )}
    </div>
  )
}
