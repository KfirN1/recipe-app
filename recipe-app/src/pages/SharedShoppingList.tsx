import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  activeList,
  copySharedList,
  getSharedList,
  joinSharedList,
  listTitle,
  ListShareNotFoundError,
} from '../lib/api/shopping'
import type { SharedShoppingList as SharedList, ShoppingRouteState } from '../lib/types'
import OpenInAppNotice from '../components/OpenInAppNotice'
import { cachedName, MAX_NAME, setMyName } from '../lib/api/profile'

// #/l/:token: someone shared a shopping list. Join it (it appears as another tab on the
// Shopping page, shared live) or copy the open items into the list I use now.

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
  const [reloadKey, setReloadKey] = useState(0)
  // Joiners name themselves, so the others see who added what (not "מישהו אחר").
  const [askName] = useState(() => !cachedName())
  const [name, setName] = useState('')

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

  function done(notice: string, listId?: string) {
    const state: ShoppingRouteState = { notice, listId }
    navigate('/shopping', { replace: true, state })
  }

  async function join() {
    setBusy('join')
    setActionError(null)
    try {
      const listId = await joinSharedList(token)
      if (askName && name.trim()) await setMyName(name).catch(() => {})
      done('הרשימה נוספה לרשימות שלכם. כל שינוי יופיע מיד אצל כולם.', listId)
    } catch (e) {
      setActionError((e as Error).message)
      setBusy(null)
    }
  }

  async function copy() {
    setBusy('copy')
    setActionError(null)
    try {
      const target = activeList()
      const n = await copySharedList(token, target?.id)
      const to = target?.title ? `ל"${target.title}"` : 'לרשימה שלכם'
      done(n === 0 ? 'לא היו פריטים פתוחים להעתקה.' : n === 1 ? `פריט אחד נוסף ${to}.` : `${n} פריטים נוספו ${to}.`)
    } catch (e) {
      setActionError((e as Error).message)
      setBusy(null)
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
          {list.is_owner ? 'זה הקישור לרשימה שלכם. שלחו אותו למי שתרצו.' : 'הרשימה הזו כבר נמצאת אצלכם.'}
        </p>
        <Link
          to="/shopping"
          state={{ listId: list.list_id } satisfies ShoppingRouteState}
          className="min-h-12 content-center rounded-full bg-brand-700 px-6 text-lg font-semibold text-white"
        >
          לרשימה
        </Link>
      </div>
    )
  }

  return (
    <article className="flex flex-col gap-5">
      <header>
        <h1 className="text-2xl font-bold">
          {list.owner_name ? `${list.owner_name} שיתפו איתכם רשימת קניות` : 'שיתפו איתכם רשימת קניות'}
        </h1>
        {!list.is_default && <p className="mt-1 text-lg font-semibold text-brand-900">"{listTitle({ ...list, is_owner: false })}"</p>}
        <p className="mt-1 text-stone-600">
          {open.length === 0 ? 'אין בה כרגע פריטים פתוחים.' : `${open.length} פריטים לקנות`}
          {bought > 0 && ` · ${bought} כבר נקנו`}
        </p>
      </header>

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

      <OpenInAppNotice what="list" label="👥 הצטרפות לרשימה">
      <div className="flex flex-col gap-3">
        {actionError && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{actionError}</p>}
        {askName && (
          <label className="flex flex-col gap-1 text-sm text-stone-600">
            השם שלכם, כדי שיראו ברשימה מי הוסיף מה
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={MAX_NAME}
              autoComplete="given-name"
              placeholder="למשל: נועה"
              className="min-h-11 rounded-xl border border-stone-300 bg-white px-3 text-base text-stone-900"
            />
          </label>
        )}
        <button
          type="button"
          onClick={join}
          disabled={busy !== null}
          className="flex min-h-16 flex-col items-start gap-1 rounded-2xl bg-brand-700 px-5 py-3 text-start text-white shadow-md active:bg-brand-900 disabled:opacity-60"
        >
          <span className="text-lg font-semibold">{busy === 'join' ? 'מצטרפים…' : '👥 הצטרפות לרשימה'}</span>
          <span className="text-sm text-white/90">
            הרשימה תופיע אצלכם ליד הרשימות שלכם. מה שמוסיפים, מוחקים או מסמנים בה מופיע מיד אצל כולם.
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
            הפריטים שעוד לא נקנו יתווספו לרשימה שפתחתם לאחרונה. אחרי זה כל רשימה נפרדת.
          </span>
        </button>
      </div>
      </OpenInAppNotice>
    </article>
  )
}
