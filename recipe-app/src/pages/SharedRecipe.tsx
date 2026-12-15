import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { getShared, saveSharedCopy, ShareNotFoundError } from '../lib/api/share'
import type { SharedRecipeView, SourceType } from '../lib/types'

// Track A owns this page: #/s/:token, a read-only preview of someone else's recipe.

const SOURCE_LABEL: Record<SourceType, string> = {
  manual: 'מתכון ביתי',
  website: 'מאתר',
  tiktok: 'מטיקטוק',
  instagram: 'מאינסטגרם',
  other: 'מקור',
}

/** iPhone/iPad Safari outside the installed app: a different (anonymous) user than the home-screen app. */
function isIosBrowserTab(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean }
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  return ios && nav.standalone !== true
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

type State =
  | { kind: 'loading' }
  | { kind: 'ready'; key: string; view: SharedRecipeView }
  | { kind: 'error'; key: string; message: string; notFound: boolean }

export default function SharedRecipe() {
  const { token = '' } = useParams()
  const navigate = useNavigate()
  const [loaded, setLoaded] = useState<State>({ kind: 'loading' })
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  const key = `${token}:${reloadKey}`
  // A result for another token (or an earlier attempt) counts as still loading.
  const state: State = loaded.kind !== 'loading' && loaded.key === key ? loaded : { kind: 'loading' }

  useEffect(() => {
    let cancelled = false
    getShared(token)
      .then((view) => !cancelled && setLoaded({ kind: 'ready', key, view }))
      .catch(
        (e: Error) =>
          !cancelled && setLoaded({ kind: 'error', key, message: e.message, notFound: e instanceof ShareNotFoundError }),
      )
    return () => {
      cancelled = true
    }
  }, [token, key])

  async function onSave() {
    setSaving(true)
    setSaveError(null)
    try {
      const id = await saveSharedCopy(token)
      navigate(`/recipe/${id}`, { replace: true })
    } catch (e) {
      setSaveError((e as Error).message)
      setSaving(false)
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(location.href)
      setCopied(true)
    } catch {
      /* the link is visible in the address bar anyway */
    }
  }

  if (state.kind === 'loading') {
    return <p className="py-16 text-center text-stone-500">טוען את המתכון…</p>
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
        <Link to="/" className="min-h-11 content-center text-brand-700 underline">
          לספר המתכונים שלי
        </Link>
      </div>
    )
  }

  const { recipe, image_url } = state.view
  const times = [
    recipe.prep_minutes ? `הכנה ${recipe.prep_minutes} דק׳` : null,
    recipe.cook_minutes ? `בישול ${recipe.cook_minutes} דק׳` : null,
    recipe.servings ? `${recipe.servings} מנות` : null,
  ].filter(Boolean)

  return (
    <article className="flex flex-col gap-5">
      <p className="rounded-xl bg-brand-100 px-4 py-2 text-sm text-brand-900">שיתפו איתך מתכון. אפשר לשמור עותק בספר שלך.</p>

      {isIosBrowserTab() && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-semibold">פתחתם את הקישור בספארי?</p>
          <p className="mt-1">
            ספארי והאפליקציה שעל מסך הבית שומרים מתכונים בנפרד. כדי שהמתכון יישמר באפליקציה: העתיקו את הקישור, פתחו את
            האפליקציה, לחצו על "הוספה" והדביקו אותו שם.
          </p>
          <button
            type="button"
            onClick={copyLink}
            className="mt-3 min-h-11 rounded-full border border-amber-400 bg-white px-4 font-medium active:bg-amber-100"
          >
            {copied ? 'הקישור הועתק ✓' : 'העתק קישור'}
          </button>
        </div>
      )}

      {image_url && <img src={image_url} alt="" className="aspect-[4/3] w-full rounded-2xl object-cover" />}

      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold">{recipe.title}</h1>
        {recipe.source_url ? (
          <a href={recipe.source_url} target="_blank" rel="noopener noreferrer" className="text-sm text-brand-700 underline">
            {SOURCE_LABEL[recipe.source_type]} · {hostOf(recipe.source_url)}
          </a>
        ) : (
          <p className="text-sm text-stone-500">{SOURCE_LABEL[recipe.source_type]}</p>
        )}
        {times.length > 0 && <p className="text-sm text-stone-600">{times.join(' · ')}</p>}
        {recipe.description && <p className="whitespace-pre-line text-stone-700">{recipe.description}</p>}
      </header>

      {recipe.ingredients.length > 0 && (
        <section>
          <h2 className="mb-2 text-lg font-semibold">מצרכים</h2>
          <ul className="flex flex-col gap-1">
            {recipe.ingredients.map((ing, i) => (
              <li key={i} className="flex gap-2">
                <span aria-hidden className="text-brand-500">
                  •
                </span>
                <span>
                  {ing.amount && <span className="font-medium">{ing.amount} </span>}
                  {ing.name}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {recipe.steps.length > 0 && (
        <section>
          <h2 className="mb-2 text-lg font-semibold">אופן ההכנה</h2>
          <ol className="flex flex-col gap-3">
            {recipe.steps.map((step, i) => (
              <li key={i} className="flex gap-3">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-900">
                  {i + 1}
                </span>
                <span className="pt-0.5">{step}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {recipe.tags.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {recipe.tags.map((t) => (
            <li key={t} className="rounded-full bg-stone-200 px-3 py-1 text-xs text-stone-700">
              {t}
            </li>
          ))}
        </ul>
      )}

      <div className="sticky bottom-24 flex flex-col gap-2 pt-2" style={{ marginBottom: 'env(safe-area-inset-bottom)' }}>
        {saveError && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{saveError}</p>}
        <button
          type="button"
          onClick={onSave}
          disabled={saving}
          className="min-h-12 rounded-full bg-brand-700 px-6 text-lg font-semibold text-white shadow-md active:bg-brand-900 disabled:opacity-60"
        >
          {saving ? 'שומר…' : 'שמור לספר שלי'}
        </button>
      </div>
    </article>
  )
}
