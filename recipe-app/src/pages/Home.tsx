// Track B owns this page.
import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { imageUrls, listRecipes, setFavorite } from '../lib/api/recipes'
import { CATEGORIES, type Recipe } from '../lib/types'
import { allTags, emptyFilter, filterRecipes, searchText, type RecipeFilter } from '../components/recipe/filter'
import RecipeCard from '../components/recipe/RecipeCard'
import { useToast } from '../components/recipe/Toast'
import { btnPrimary, btnSecondary, chip, input } from '../components/recipe/ui'

// Kept between visits so "back" from a recipe shows the list (and the search) at once.
let cachedRecipes: Recipe[] | null = null
let lastFilter: RecipeFilter = emptyFilter()

export default function Home() {
  const [recipes, setRecipes] = useState<Recipe[] | null>(cachedRecipes)
  const [error, setError] = useState<string | null>(null)
  const [images, setImages] = useState<Record<string, string>>({})
  const [filter, setFilterState] = useState<RecipeFilter>(lastFilter)
  const { toast, show } = useToast()

  const setFilter = useCallback((patch: Partial<RecipeFilter>) => {
    setFilterState((f) => (lastFilter = { ...f, ...patch }))
  }, [])

  useEffect(() => {
    let cancelled = false
    listRecipes()
      .then(async (list) => {
        if (cancelled) return
        cachedRecipes = list
        setRecipes(list)
        setError(null)
        const urls = await imageUrls(list.map((r) => r.image_path))
        if (!cancelled) setImages(urls)
      })
      .catch(() => !cancelled && setError('לא הצלחנו לטעון את המתכונים. בדוק את החיבור ונסה שוב.'))
    return () => {
      cancelled = true
    }
  }, [])

  const index = useMemo(() => new Map((recipes ?? []).map((r) => [r, searchText(r)])), [recipes])
  const query = useDeferredValue(filter.query)
  const visible = useMemo(
    () => filterRecipes(recipes ?? [], { ...filter, query }, index),
    [recipes, filter, query, index],
  )
  const tags = useMemo(() => allTags(recipes ?? []), [recipes])
  const categories = useMemo(() => {
    const extra = new Set((recipes ?? []).map((r) => r.category).filter((c): c is string => !!c))
    for (const c of CATEGORIES) extra.delete(c)
    return [...CATEGORIES, ...extra]
  }, [recipes])

  const toggleFavorite = useCallback(
    async (r: Recipe) => {
      const flip = (list: Recipe[] | null, v: boolean) =>
        (cachedRecipes = list?.map((x) => (x.id === r.id ? { ...x, is_favorite: v } : x)) ?? null)
      setRecipes((list) => flip(list, !r.is_favorite))
      try {
        await setFavorite(r.id, !r.is_favorite)
      } catch {
        setRecipes((list) => flip(list, r.is_favorite))
        show('השמירה נכשלה. נסה שוב.', { error: true })
      }
    },
    [show],
  )

  const filtering = !!(filter.query.trim() || filter.category || filter.tag || filter.favoritesOnly)

  return (
    <div>
      <header className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">המתכונים שלי</h1>
        <Link to="/new" className={btnPrimary} aria-label="מתכון חדש">
          <span aria-hidden>＋</span> חדש
        </Link>
      </header>

      {error && (
        <p className="mb-4 rounded-xl bg-red-50 p-3 text-red-800" role="alert">
          {error}
        </p>
      )}

      {recipes === null && !error && <p className="py-12 text-center text-stone-500">טוען מתכונים…</p>}

      {recipes && recipes.length === 0 && <EmptyState />}

      {recipes && recipes.length > 0 && (
        <>
          <div className="space-y-3">
            <input
              type="search"
              inputMode="search"
              enterKeyHint="search"
              value={filter.query}
              onChange={(e) => setFilter({ query: e.target.value })}
              placeholder="חיפוש לפי שם, מרכיב, תגית…"
              aria-label="חיפוש מתכונים"
              className={`${input} rounded-full ps-4`}
            />
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
              <button
                type="button"
                className={chip(filter.favoritesOnly)}
                aria-pressed={filter.favoritesOnly}
                onClick={() => setFilter({ favoritesOnly: !filter.favoritesOnly })}
              >
                ♥ מועדפים
              </button>
              <button type="button" className={chip(!filter.category)} onClick={() => setFilter({ category: null })}>
                הכל
              </button>
              {categories.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={chip(filter.category === c)}
                  aria-pressed={filter.category === c}
                  onClick={() => setFilter({ category: filter.category === c ? null : c })}
                >
                  {c}
                </button>
              ))}
            </div>
            {tags.length > 0 && (
              <select
                value={filter.tag ?? ''}
                onChange={(e) => setFilter({ tag: e.target.value || null })}
                aria-label="סינון לפי תגית"
                className={`${input} w-auto rounded-full`}
              >
                <option value="">כל התגיות</option>
                {tags.map((t) => (
                  <option key={t} value={t}>
                    #{t}
                  </option>
                ))}
              </select>
            )}
          </div>

          {visible.length === 0 ? (
            <div className="py-12 text-center text-stone-500">
              <p>לא נמצאו מתכונים מתאימים.</p>
              {filtering && (
                <button type="button" className={`${btnSecondary} mt-3`} onClick={() => setFilter(emptyFilter())}>
                  נקה סינון
                </button>
              )}
            </div>
          ) : (
            <>
              {filtering && (
                <p className="mt-3 text-sm text-stone-500">
                  {visible.length} מתוך {recipes.length} מתכונים
                </p>
              )}
              <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {visible.map((r) => (
                  <RecipeCard
                    key={r.id}
                    recipe={r}
                    image={r.image_path ? images[r.image_path] : undefined}
                    onToggleFavorite={toggleFavorite}
                  />
                ))}
              </ul>
            </>
          )}
        </>
      )}
      {toast}
    </div>
  )
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center py-12 text-center">
      <span className="text-6xl" aria-hidden>
        📖
      </span>
      <h2 className="mt-4 text-xl font-semibold">ספר המתכונים שלך ריק</h2>
      <p className="mt-2 max-w-xs text-stone-600">
        שמור מתכון מסרטון בטיקטוק או באינסטגרם, מאתר מתכונים, או כתוב מתכון משלך.
      </p>
      <div className="mt-6 flex w-full max-w-xs flex-col gap-3">
        <Link to="/add" className={btnPrimary}>
          🔗 מקישור
        </Link>
        <Link to="/new" className={btnSecondary}>
          ✍️ מתכון משלי
        </Link>
      </div>
    </div>
  )
}
