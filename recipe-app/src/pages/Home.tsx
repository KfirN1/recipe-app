// Track B owns this page.
import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { imageUrls, listRecipes, setFavorite } from '../lib/api/recipes'
import { listFolders, setRecipeGrouping } from '../lib/api/folders'
import { CATEGORIES, CATEGORY_EMOJI, type Recipe, type RecipeFolder } from '../lib/types'
import { suggestCategories } from '../components/recipe/categorize'
import FolderSheet from '../components/recipe/FolderSheet'
import { allTags, emptyFilter, filterRecipes, searchText, type RecipeFilter } from '../components/recipe/filter'
import RecipeCard from '../components/recipe/RecipeCard'
import { useToast } from '../components/recipe/Toast'
import { addChip, btnPrimary, btnSecondary, chip, folderChip, input } from '../components/recipe/ui'

// Kept between visits so "back" from a recipe shows the list (and the search) at once.
let cachedRecipes: Recipe[] | null = null
let cachedFolders: RecipeFolder[] = []
let lastFilter: RecipeFilter = emptyFilter()

export default function Home() {
  const [recipes, setRecipes] = useState<Recipe[] | null>(cachedRecipes)
  const [error, setError] = useState<string | null>(null)
  const [images, setImages] = useState<Record<string, string>>({})
  const [filter, setFilterState] = useState<RecipeFilter>(lastFilter)
  const { toast, show } = useToast()
  const [folders, setFolders] = useState<RecipeFolder[]>(cachedFolders)
  /** the folder sheet: 'new', or the folder being edited */
  const [folderSheet, setFolderSheet] = useState<'new' | RecipeFolder | null>(null)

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
        fillCategories(list).then((filled) => {
          if (cancelled || !filled.length) return
          const byId = new Map(filled.map((r) => [r.id, r]))
          setRecipes((cur) => (cachedRecipes = cur?.map((r) => byId.get(r.id) ?? r) ?? null))
        })
        const urls = await imageUrls(list.map((r) => r.image_path))
        if (!cancelled) setImages(urls)
      })
      .catch(() => !cancelled && setError('לא הצלחנו לטעון את המתכונים. בדוק את החיבור ונסה שוב.'))
    listFolders().then((list) => {
      if (cancelled) return
      cachedFolders = list
      setFolders(list)
    }, () => {})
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
  // Categories in use (with how many recipes), in the usual order, then any of the user's own.
  const categories = useMemo(() => {
    const counts = new Map<string, number>()
    for (const r of recipes ?? []) for (const c of r.categories) counts.set(c, (counts.get(c) ?? 0) + 1)
    const order = [...CATEGORIES, ...[...counts.keys()].filter((c) => !(CATEGORIES as readonly string[]).includes(c))]
    return order.filter((c) => counts.has(c) || c === filter.category).map((c) => ({ name: c, count: counts.get(c) ?? 0 }))
  }, [recipes, filter.category])
  const folderCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const r of recipes ?? []) for (const f of r.folder_ids) counts.set(f, (counts.get(f) ?? 0) + 1)
    return counts
  }, [recipes])
  const activeFolder = folders.find((f) => f.id === filter.folder) ?? null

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

  const filtering = !!(filter.query.trim() || filter.category || filter.folder || filter.tag || filter.favoritesOnly)

  return (
    <div>
      <header className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">המתכונים שלי</h1>
        <Link to="/add" className={btnPrimary} aria-label="מתכון חדש">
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
              <button
                type="button"
                className={chip(!filter.category && !filter.folder)}
                onClick={() => setFilter({ category: null, folder: null })}
              >
                הכל
              </button>
              {folders.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={folderChip(filter.folder === f.id)}
                  aria-pressed={filter.folder === f.id}
                  onClick={() => setFilter({ folder: filter.folder === f.id ? null : f.id, category: null })}
                >
                  <span aria-hidden>{f.emoji}</span> {f.name}
                  <span className="text-xs opacity-60">{folderCounts.get(f.id) ?? 0}</span>
                </button>
              ))}
              {folders.length > 0 && categories.length > 0 && <span className="my-2 w-px shrink-0 bg-stone-300" aria-hidden />}
              {categories.map(({ name: c, count }) => (
                <button
                  key={c}
                  type="button"
                  className={chip(filter.category === c)}
                  aria-pressed={filter.category === c}
                  onClick={() => setFilter({ category: filter.category === c ? null : c, folder: null })}
                >
                  {CATEGORY_EMOJI[c] && <span aria-hidden className="me-1">{CATEGORY_EMOJI[c]}</span>}
                  {c}
                  <span className="ms-1.5 text-xs opacity-60">{count}</span>
                </button>
              ))}
              <button type="button" className={addChip} onClick={() => setFolderSheet('new')}>
                ＋ תיקייה
              </button>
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
              {activeFolder && filter.query.trim() === '' && !filter.tag && !filter.favoritesOnly ? (
                <>
                  <p className="text-4xl" aria-hidden>
                    {activeFolder.emoji}
                  </p>
                  <p className="mt-2">התיקייה «{activeFolder.name}» עוד ריקה.</p>
                  <p className="mt-1 text-sm">פותחים מתכון ולוחצים על 📁 כדי לשייך אותו לתיקייה.</p>
                  <button type="button" className={`${btnSecondary} mt-3`} onClick={() => setFolderSheet(activeFolder)}>
                    ✏️ עריכת התיקייה
                  </button>
                </>
              ) : (
                <p>לא נמצאו מתכונים מתאימים.</p>
              )}
              {filtering && (
                <button type="button" className={`${btnSecondary} mt-3`} onClick={() => setFilter(emptyFilter())}>
                  נקה סינון
                </button>
              )}
            </div>
          ) : (
            <>
              {activeFolder ? (
                <div className="mt-2 flex items-center justify-between gap-2 text-sm text-stone-500">
                  <span>
                    {visible.length === 1 ? 'מתכון אחד' : `${visible.length} מתכונים`} בתיקייה «{activeFolder.name}»
                  </span>
                  <button type="button" className="min-h-11 px-2 font-medium text-brand-700" onClick={() => setFolderSheet(activeFolder)}>
                    ✏️ עריכת התיקייה
                  </button>
                </div>
              ) : (
                filtering && (
                  <p className="mt-3 text-sm text-stone-500">
                    {visible.length} מתוך {recipes.length} מתכונים
                  </p>
                )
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
      {folderSheet && (
        <FolderSheet
          folder={folderSheet === 'new' ? undefined : folderSheet}
          recipes={folderSheet === 'new' ? (recipes ?? undefined) : undefined}
          onClose={() => setFolderSheet(null)}
          onSaved={(folder, addedIds) => {
            setFolders((list) => (cachedFolders = list.some((f) => f.id === folder.id) ? list.map((f) => (f.id === folder.id ? folder : f)) : [...list, folder]))
            if (addedIds.length)
              setRecipes((list) => (cachedRecipes = list?.map((r) => (addedIds.includes(r.id) ? { ...r, folder_ids: [...r.folder_ids, folder.id] } : r)) ?? null))
            setFilter({ folder: folder.id, category: null })
            setFolderSheet(null)
          }}
          onDeleted={(id) => {
            setFolders((list) => (cachedFolders = list.filter((f) => f.id !== id)))
            setRecipes((list) => (cachedRecipes = list?.map((r) => ({ ...r, folder_ids: r.folder_ids.filter((f) => f !== id) })) ?? null))
            setFilter({ folder: null })
            setFolderSheet(null)
          }}
        />
      )}
      {toast}
    </div>
  )
}

/**
 * Recipes saved before categories were suggested have none: fill them in once per device and
 * account (Home keeps its order: the database does not count this as an edit).
 */
async function fillCategories(list: Recipe[]): Promise<Recipe[]> {
  const key = `categories-filled-v1:${list[0]?.user_id ?? ''}`
  try {
    if (!list.length || localStorage.getItem(key)) return []
  } catch {
    return []
  }
  const todo = list.flatMap((r) => {
    if (r.categories.length) return []
    const categories = suggestCategories(r).categories
    return categories.length ? [{ id: r.id, categories }] : []
  })
  const out: Recipe[] = []
  try {
    for (let i = 0; i < todo.length; i += 5)
      out.push(...(await Promise.all(todo.slice(i, i + 5).map((t) => setRecipeGrouping(t.id, { categories: t.categories })))))
    localStorage.setItem(key, '1')
  } catch {
    /* try again next time */
  }
  return out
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
          ＋ מתכון חדש
        </Link>
      </div>
    </div>
  )
}
