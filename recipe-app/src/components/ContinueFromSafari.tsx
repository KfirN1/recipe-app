import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { listShareTokenFromUrl, shareTokenFromUrl } from '../lib/api/import'
import { joinSharedList } from '../lib/api/shopping'
import { isIosApp } from '../lib/handoff'
import type { ShoppingRouteState } from '../lib/types'

const SHOW_MS = 90_000

/**
 * iPhone home-screen app only: for a while after the app opens or comes back, a banner offers
 * to continue with a link copied in Safari (see OpenInAppNotice). One tap pastes it: a list is
 * joined and opened on the Shopping page, a recipe opens on its save page.
 */
export default function ContinueFromSafari() {
  const [enabled] = useState(isIosApp)
  const [visible, setVisible] = useState(enabled)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const hideTimer = useRef<number | undefined>(undefined)
  const navigate = useNavigate()
  const { pathname } = useLocation()

  useEffect(() => {
    if (!enabled) return
    const show = () => {
      setVisible(true)
      setMessage(null)
      window.clearTimeout(hideTimer.current)
      hideTimer.current = window.setTimeout(() => setVisible(false), SHOW_MS)
    }
    show()
    const onVisible = () => document.visibilityState === 'visible' && show()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.clearTimeout(hideTimer.current)
    }
  }, [enabled])

  // Not on the shared pages themselves.
  if (!visible || pathname.startsWith('/s/') || pathname.startsWith('/l/')) return null

  async function go() {
    setBusy(true)
    setMessage(null)
    try {
      let text = ''
      try {
        text = await navigator.clipboard.readText()
      } catch {
        setMessage('אין גישה ללוח. נסו שוב ובחרו "הדבק".')
        return
      }
      const listToken = listShareTokenFromUrl(text)
      if (listToken) {
        const listId = await joinSharedList(listToken)
        const state: ShoppingRouteState = { listId, notice: 'הרשימה נוספה לרשימות שלכם' }
        setVisible(false)
        navigate('/shopping', { state })
        return
      }
      const recipeToken = shareTokenFromUrl(text)
      if (recipeToken) {
        setVisible(false)
        navigate(`/s/${recipeToken}`)
        return
      }
      setMessage('לא מצאנו קישור. בספארי הקישו קודם על הכפתור הירוק.')
    } catch (e) {
      setMessage((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mb-4 rounded-2xl bg-brand-700 p-3 text-white shadow-md">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={go}
          disabled={busy}
          className="flex min-h-11 flex-1 flex-col items-start rounded-xl px-2 text-start active:bg-white/10 disabled:opacity-70"
        >
          <span className="font-bold">{busy ? 'ממשיכים…' : '📲 להמשיך'}</span>
          <span className="text-sm text-white/90">קיבלתם רשימה או מתכון ופתחתם בספארי? הקישו כאן</span>
        </button>
        <button
          type="button"
          onClick={() => setVisible(false)}
          aria-label="סגירה"
          className="flex size-11 shrink-0 items-center justify-center rounded-full text-xl active:bg-white/10"
        >
          ×
        </button>
      </div>
      {message && <p className="mt-2 rounded-lg bg-white/15 px-3 py-2 text-sm">{message}</p>}
    </div>
  )
}
