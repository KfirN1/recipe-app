import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  copySharedList,
  getSharedList,
  joinSharedList,
  ListShareNotFoundError,
} from '../lib/api/shopping'
import type { SharedShoppingList as SharedList, ShoppingRouteState } from '../lib/types'

// #/l/:token: someone shared their shopping list. Join it (one live list for the household)
// or copy the open items into my own list.

/** iPhone/iPad Safari outside the installed app: a different (anonymous) user than the home-screen app. */
function isIosBrowserTab(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean }
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  return ios && nav.standalone !== true
}

type State =
  | { kind: 'loading' }
  | { kind: 'ready'; key: string; list: SharedList }
  | { kind: 'error'; key: string; message: string; notFound: boolean }

export default function SharedShoppingList() {
  const { token = '' } = useParams()
  const navigate = useNavigate()
  const [loaded, setLoaded] = useState<State>({ kind: 'loading' })
  const [busy, setBusy] = useState<'join' | 'copy' | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [copiedLink, setCopiedLink] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  const key = `${token}:${reloadKey}`
  const state: State = loaded.kind !== 'loading' && loaded.key === key ? loaded : { kind: 'loading' }

  useEffect(() => {
    let cancelled = false
    getSharedList(token)
      .then((list) => !cancelled && setLoaded({ kind: 'ready', key, list }))
      .catch(
        (e: Error) =>
          !cancelled &&
          setLoaded({ kind: 'error', key, message: e.message, notFound: e instanceof ListShareNotFoundError }),
      )
    return () => {
      cancelled = true
    }
  }, [token, key])

  function done(notice: string) {
    const state: ShoppingRouteState = { notice }
    navigate('/shopping', { replace: true, state })
  }

  async function join() {
    setBusy('join')
    setActionError(null)
    try {
      await joinSharedList(token)
      done('הצטרפתם לרשימה המשותפת. כל שינוי יופיע מיד אצל כולם.')
    } catch (e) {
      setActionError((e as Error).message)
      setBusy(null)
    }
  }

  async function copy() {
    setBusy('copy')
    setActionError(null)
    try {
      const n = await copySharedList(token)
      done(n === 0 ? 'לא היו פריטים פתוחים להעתקה.' : n === 1 ? 'פריט אחד נוסף לרשימה שלכם.' : `${n} פריטים נוספו לרשימה שלכם.`)
    } catch (e) {
      setActionError((e as Error).message)
      setBusy(null)
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(location.href)
      setCopiedLink(true)
    } catch {
      /* the link is visible in the address bar anyway */
    }
  }

  if (state.kind === 'loading') {
    return <p className="py-16 text-center text-stone-500">טוען את הרשימה…</p>
  }

  if (state.kind === 'error') {
    return (
      <div className="flex flex-col items-center gap-4 py-16 text-center">
        <p className="text-4xl" aria-hidden>
          {state.notFound ? '🔗' : '⚠️'}
        </p>
        <p className="text-lg text-stone-700">{state.message}</p>
        {!state.notFound && (
          <button
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
            className="min-h-11 rounded-full border border-stone-300 px-5 text-stone-700"
          >
            נסו שוב
          </button>
        )}
        <Link to="/shopping" className="min-h-11 content-center text-brand-700 underline">
          לרשימת הקניות שלי
        </Link>
      </div>
    )
  }

  const { list } = state
  const open = list.items.filter((i) => !i.checked)
  const bought = list.items.length - open.length

  if (list.is_owner || list.is_member) {
    return (
      <div className="flex flex-col items-center gap-4 py-16 text-center">
        <p className="text-4xl" aria-hidden>
          🛒
        </p>
        <p className="text-lg text-stone-700">
          {list.is_owner ? 'זה הקישור לרשימה שלכם. שלחו אותו למי שתרצו.' : 'אתם כבר ברשימה המשותפת הזו.'}
        </p>
        <Link
          to="/shopping"
          className="min-h-12 content-center rounded-full bg-brand-700 px-6 text-lg font-semibold text-white"
        >
          לרשימת הקניות
        </Link>
      </div>
    )
  }

  return (
    <article className="flex flex-col gap-5">
      <header>
        <h1 className="text-2xl font-bold">שיתפו איתך רשימת קניות</h1>
        <p className="mt-1 text-stone-600">
          {open.length === 0 ? 'אין בה כרגע פריטים פתוחים.' : `${open.length} פריטים לקנות`}
          {bought > 0 && ` · ${bought} כבר נקנו`}
        </p>
      </header>

      {isIosBrowserTab() && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-semibold">פתחתם את הקישור בספארי?</p>
          <p className="mt-1">
            ספארי והאפליקציה שעל מסך הבית נפרדים. כדי שהרשימה תופיע באפליקציה: העתיקו את הקישור, פתחו את האפליקציה, לחצו
            על "הוספה" והדביקו אותו שם.
          </p>
          <button
            type="button"
            onClick={copyLink}
            className="mt-3 min-h-11 rounded-full border border-amber-400 bg-white px-4 font-medium active:bg-amber-100"
          >
            {copiedLink ? 'הקישור הועתק ✓' : 'העתק קישור'}
          </button>
        </div>
      )}

      {open.length > 0 && (
        <ul className="divide-y divide-stone-100 overflow-hidden rounded-2xl bg-white shadow-sm">
          {open.slice(0, 30).map((item, i) => (
            <li key={i} className="px-4 py-3">
              {item.text}
            </li>
          ))}
          {open.length > 30 && <li className="px-4 py-3 text-stone-500">ועוד {open.length - 30}…</li>}
        </ul>
      )}

      <div className="flex flex-col gap-3">
        {actionError && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{actionError}</p>}
        <button
          type="button"
          onClick={join}
          disabled={busy !== null}
          className="flex min-h-16 flex-col items-start gap-1 rounded-2xl bg-brand-700 px-5 py-3 text-start text-white shadow-md active:bg-brand-900 disabled:opacity-60"
        >
          <span className="text-lg font-semibold">{busy === 'join' ? 'מצטרפים…' : '👥 הצטרפות לרשימה'}</span>
          <span className="text-sm text-white/90">
            רשימה אחת לכולם: מה שמוסיפים, מוחקים או מסמנים מופיע מיד אצל כולם. גם "הוסף לרשימת הקניות" ממתכון יגיע
            אליה.
          </span>
        </button>
        <button
          type="button"
          onClick={copy}
          disabled={busy !== null || open.length === 0}
          className="flex min-h-16 flex-col items-start gap-1 rounded-2xl border border-brand-700 bg-white px-5 py-3 text-start text-brand-900 active:bg-brand-50 disabled:opacity-50"
        >
          <span className="text-lg font-semibold">{busy === 'copy' ? 'מעתיקים…' : '📋 העתקה לרשימה שלי'}</span>
          <span className="text-sm text-stone-600">
            הפריטים שעוד לא נקנו יתווספו לרשימה שלכם. אחרי זה כל רשימה נפרדת.
          </span>
        </button>
      </div>
    </article>
  )
}
