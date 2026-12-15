// Track C: shopping list grouped by recipe, optimistic updates, offline read from the service-worker cache.
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  addItems,
  clearChecked,
  deleteItem,
  listItemsWithRecipe,
  setChecked,
  type ShoppingItemWithRecipe,
} from '../lib/api/shopping'
import { buildShareText, groupItems, splitInput } from '../components/shopping/list'
import { useOnline } from '../components/shopping/useOnline'
import ShoppingRow from '../components/shopping/ShoppingRow'

export default function Shopping() {
  const online = useOnline()
  const [items, setItems] = useState<ShoppingItemWithRecipe[] | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [draft, setDraft] = useState('')
  const [adding, setAdding] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const toastTimer = useRef<number | undefined>(undefined)

  const say = useCallback((text: string) => {
    setToast(text)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 3000)
  }, [])
  useEffect(() => () => window.clearTimeout(toastTimer.current), [])

  // Load on open, again when the connection comes back, and on "נסו שוב".
  // Offline, the service worker answers from its last cached copy (NetworkFirst).
  const [reloadKey, setReloadKey] = useState(0)
  const reload = () => setReloadKey((k) => k + 1)
  useEffect(() => {
    let cancelled = false
    listItemsWithRecipe()
      .then((list) => {
        if (cancelled) return
        setItems(list)
        setLoadError(false)
      })
      .catch(() => !cancelled && setLoadError(true))
    return () => {
      cancelled = true
    }
  }, [online, reloadKey])

  const groups = useMemo(() => groupItems(items ?? []), [items])
  const checkedCount = items?.filter((i) => i.checked).length ?? 0
  const leftCount = (items?.length ?? 0) - checkedCount

  const failed = () => say(online ? 'משהו השתבש, נסו שוב' : 'אין חיבור לאינטרנט. השינוי לא נשמר')

  async function toggle(item: ShoppingItemWithRecipe) {
    const checked = !item.checked
    setItems((list) => list?.map((i) => (i.id === item.id ? { ...i, checked } : i)) ?? null)
    try {
      await setChecked(item.id, checked)
    } catch {
      setItems((list) => list?.map((i) => (i.id === item.id ? { ...i, checked: !checked } : i)) ?? null)
      failed()
    }
  }

  /** Puts removed items back after a failed delete, without undoing changes made meanwhile. */
  const restore = (removed: ShoppingItemWithRecipe[]) =>
    setItems((list) => {
      const ids = new Set((list ?? []).map((i) => i.id))
      return [...(list ?? []), ...removed.filter((i) => !ids.has(i.id))]
    })

  async function remove(item: ShoppingItemWithRecipe) {
    setItems((list) => list?.filter((i) => i.id !== item.id) ?? null)
    try {
      await deleteItem(item.id)
    } catch {
      restore([item])
      failed()
    }
  }

  async function removeChecked() {
    if (checkedCount === 0) return
    const removed = (items ?? []).filter((i) => i.checked)
    setItems((list) => list?.filter((i) => !i.checked) ?? null)
    try {
      await clearChecked()
    } catch {
      restore(removed)
      failed()
    }
  }

  async function add(e: FormEvent) {
    e.preventDefault()
    const texts = splitInput(draft)
    if (texts.length === 0 || adding) return
    setAdding(true)
    try {
      const created = await addItems(texts)
      setItems((list) => [...(list ?? []), ...created.map((c) => ({ ...c, recipe_title: null }))])
      setDraft('')
    } catch {
      failed()
    } finally {
      setAdding(false)
    }
  }

  async function share() {
    const text = buildShareText(items ?? [])
    if (!text) return
    if (navigator.share) {
      try {
        await navigator.share({ title: 'רשימת קניות', text })
        return
      } catch (err) {
        if ((err as Error).name === 'AbortError') return // the user closed the share sheet
      }
    }
    try {
      await navigator.clipboard.writeText(text)
      say('הרשימה הועתקה. אפשר להדביק בוואטסאפ')
    } catch {
      say('לא הצלחנו לשתף או להעתיק')
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">רשימת קניות</h1>
        {!online && (
          <span className="rounded-full bg-stone-200 px-3 py-1 text-sm font-medium text-stone-700" role="status">
            📴 אופליין
          </span>
        )}
      </header>

      <form onSubmit={add} className="flex gap-2">
        <label htmlFor="new-item" className="sr-only">
          פריט חדש
        </label>
        <input
          id="new-item"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="להוסיף פריט, למשל: חלב"
          enterKeyHint="done"
          autoComplete="off"
          className="min-h-12 min-w-0 flex-1 rounded-xl border border-stone-300 bg-white px-4 text-lg focus:border-brand-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!draft.trim() || adding}
          className="min-h-12 shrink-0 rounded-xl bg-brand-700 px-5 text-lg font-semibold text-white disabled:opacity-40"
        >
          הוסף
        </button>
      </form>

      {items === null && !loadError && <p className="py-8 text-center text-stone-500">טוען…</p>}

      {items === null && loadError && (
        <div className="rounded-xl bg-white p-6 text-center">
          <p className="text-stone-700">{online ? 'לא הצלחנו לטעון את הרשימה.' : 'אין חיבור, ואין עותק שמור של הרשימה.'}</p>
          <button onClick={reload} className="mt-3 min-h-11 rounded-xl px-4 font-semibold text-brand-700">
            נסו שוב
          </button>
        </div>
      )}

      {items !== null && items.length === 0 && (
        <div className="flex flex-col items-center gap-2 rounded-2xl bg-white px-6 py-10 text-center">
          <span className="text-5xl" aria-hidden>
            🛒
          </span>
          <p className="text-lg font-semibold">הרשימה ריקה</p>
          <p className="text-stone-600">
            הוסיפו פריט למעלה, או פתחו{' '}
            <Link to="/" className="font-semibold text-brand-700 underline">
              מתכון
            </Link>{' '}
            ולחצו "הוסף לרשימת הקניות".
          </p>
        </div>
      )}

      {items !== null && items.length > 0 && (
        <>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={share}
              disabled={leftCount === 0}
              className="min-h-11 flex-1 rounded-xl border border-brand-700 bg-white px-4 font-semibold text-brand-700 disabled:opacity-40"
            >
              📤 שתף רשימה
            </button>
            <button
              onClick={removeChecked}
              disabled={checkedCount === 0}
              className="min-h-11 flex-1 rounded-xl border border-stone-300 bg-white px-4 font-semibold text-stone-700 disabled:opacity-40"
            >
              🧹 נקה מסומנים{checkedCount > 0 ? ` (${checkedCount})` : ''}
            </button>
          </div>

          <p className="text-sm text-stone-500" aria-live="polite">
            {leftCount === 0 ? 'הכול נקנה! 🎉' : `נשארו ${leftCount} פריטים`}
          </p>

          {groups.map((g) => (
            <section key={g.key} aria-label={g.title}>
              <h2 className={`mb-1 flex items-center gap-2 text-lg font-bold ${g.done ? 'text-stone-400' : 'text-brand-900'}`}>
                {g.recipeId ? (
                  <Link to={`/recipe/${g.recipeId}`} className="py-2 underline-offset-4 hover:underline">
                    {g.title}
                  </Link>
                ) : (
                  <span className="py-2">{g.title}</span>
                )}
              </h2>
              <ul className="divide-y divide-stone-100 overflow-hidden rounded-2xl bg-white shadow-sm">
                {g.items.map((item) => (
                  <ShoppingRow key={item.id} item={item} onToggle={() => toggle(item)} onDelete={() => remove(item)} />
                ))}
              </ul>
            </section>
          ))}
        </>
      )}

      {toast && (
        <div
          role="status"
          className="fixed inset-x-4 z-20 mx-auto max-w-md rounded-xl bg-stone-900 px-4 py-3 text-center text-white shadow-lg"
          style={{ bottom: 'calc(5.5rem + env(safe-area-inset-bottom))' }}
        >
          {toast}
        </div>
      )}
    </div>
  )
}
