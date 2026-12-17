// Track B owns this page.
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { deleteRecipe, getRecipe, imageUrl, RecipeNotFoundError, setFavorite, updateRecipe } from '../lib/api/recipes'
import { addedToLabel, addItems, ingredientText, isSectionRow } from '../lib/api/shopping'
import { scaleIngredient } from '../lib/ingredients'
import { listFolders } from '../lib/api/folders'
import { CATEGORY_EMOJI, type Recipe, type RecipeFolder } from '../lib/types'
import AssignSheet from '../components/recipe/AssignSheet'
import ShareButton from '../components/ShareButton'
import { EditIcon } from '../components/icons'
import FavoriteButton from '../components/recipe/FavoriteButton'
import RecipeImage from '../components/recipe/RecipeImage'
import SourceBadge from '../components/recipe/SourceBadge'
import { useToast } from '../components/recipe/Toast'
import { sourceButtonLabel, sourceHost } from '../components/recipe/source'
import { LIMITS } from '../components/recipe/validate'
import { btnDanger, btnPrimary, btnSecondary, card, input } from '../components/recipe/ui'

export default function RecipeView() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [recipe, setRecipe] = useState<Recipe | null>(null)
  const [image, setImage] = useState<string | null>(null)
  // Which id the result belongs to, so navigating to another recipe shows "loading" without an extra render.
  const [result, setResult] = useState<{ id: string; status: 'ready' | 'missing' | 'error' } | null>(null)
  const state = result?.id === id ? result.status : 'loading'
  const [checked, setChecked] = useState<Set<number>>(new Set())
  const [busy, setBusy] = useState(false)
  const [assigning, setAssigning] = useState(false)
  const [folders, setFolders] = useState<RecipeFolder[]>([])
  // How many servings to cook (null = as written). Recipes without servings use a multiplier.
  const [scaleBy, setScaleBy] = useState<{ id: string; value: number } | null>(null)
  const { toast, show } = useToast()

  useEffect(() => {
    listFolders().then(setFolders, () => {})
  }, [assigning])

  useEffect(() => {
    let cancelled = false
    getRecipe(id)
      .then(async (r) => {
        if (cancelled) return
        setRecipe(r)
        setImage(null)
        setResult({ id, status: 'ready' })
        const url = await imageUrl(r.image_path)
        if (!cancelled) setImage(url)
      })
      .catch((e: unknown) => {
        if (!cancelled) setResult({ id, status: e instanceof RecipeNotFoundError ? 'missing' : 'error' })
      })
    return () => {
      cancelled = true
    }
  }, [id])

  if (state === 'loading') return <p className="py-12 text-center text-stone-500">טוען…</p>
  if (state !== 'ready' || !recipe)
    return (
      <div className="py-12 text-center">
        <p className="text-stone-600">
          {state === 'missing' ? 'המתכון לא נמצא. אולי הוא נמחק.' : 'לא הצלחנו לטעון את המתכון. בדוק את החיבור ונסה שוב.'}
        </p>
        <Link to="/" className={`${btnSecondary} mt-4`}>
          לכל המתכונים
        </Link>
      </div>
    )

  const r = recipe
  const host = sourceHost(r.source_url)
  const scaleValue = scaleBy?.id === r.id ? scaleBy.value : null
  // servings: the number of servings shown; factor: how much to multiply amounts by
  const servings = r.servings ? (scaleValue ?? r.servings) : null
  const factor = r.servings ? servings! / r.servings : (scaleValue ?? 1)
  const shown = r.ingredients.map((ing) => (isSectionRow(ing) ? ing : scaleIngredient(ing, factor)))
  const setScale = (value: number) => setScaleBy({ id: r.id, value })

  async function toggleFavorite() {
    const v = !r.is_favorite
    setRecipe({ ...r, is_favorite: v })
    try {
      await setFavorite(r.id, v)
    } catch {
      setRecipe({ ...r, is_favorite: !v })
      show('השמירה נכשלה. נסה שוב.', { error: true })
    }
  }

  /** Section rows such as "לבצק:" are headings, not things to buy. */
  const buyable = r.ingredients.map((ing, i) => (isSectionRow(ing) ? -1 : i)).filter((i) => i >= 0)
  const allChecked = buyable.length > 0 && buyable.every((i) => checked.has(i))

  async function addToShopping(onlySelected: boolean) {
    const items = shown.filter((ing, i) => !isSectionRow(ing) && (!onlySelected || checked.has(i)))
    // shopping_items.text is max 300 characters.
    const texts = items.map((i) => ingredientText(i).slice(0, 300))
    if (texts.length === 0) return
    setBusy(true)
    try {
      await addItems(texts, r.id)
      show(texts.length === 1 ? `פריט אחד נוסף ${addedToLabel()}` : `${texts.length} פריטים נוספו ${addedToLabel()}`)
      setChecked(new Set())
    } catch {
      show('ההוספה לרשימת הקניות נכשלה', { error: true })
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!window.confirm(`למחוק את "${r.title}"? אי אפשר לבטל את זה.`)) return
    setBusy(true)
    try {
      await deleteRecipe(r)
      navigate('/', { replace: true })
    } catch {
      setBusy(false)
      show('המחיקה נכשלה. נסה שוב.', { error: true })
    }
  }

  const toggle = (i: number) =>
    setChecked((s) => {
      const next = new Set(s)
      if (next.has(i)) next.delete(i)
      else next.add(i)
      return next
    })

  return (
    <article className="-mx-4 -mt-4">
      <div className="relative">
        <RecipeImage src={image} alt={r.title} eager className={r.image_path ? 'aspect-[4/3] max-h-[60vh] w-full' : 'h-44 w-full'} />
        <button
          type="button"
          onClick={() => (history.length > 1 ? navigate(-1) : navigate('/'))}
          aria-label="חזרה"
          className="absolute start-3 top-3 inline-flex size-11 items-center justify-center rounded-full bg-white/90 text-xl shadow"
        >
          <span aria-hidden>→</span>
        </button>
        {/* Favorite, edit and share: round buttons in one column on the image */}
        <div className="absolute end-3 top-3 flex flex-col gap-2">
          <FavoriteButton value={r.is_favorite} onToggle={toggleFavorite} className="bg-white/90 shadow" />
          <Link
            to={`/recipe/${r.id}/edit`}
            aria-label="עריכת המתכון"
            className="inline-flex size-11 items-center justify-center rounded-full bg-white/90 text-brand-700 shadow active:scale-90"
          >
            <EditIcon />
          </Link>
          <ShareButton recipe={r} className="bg-white/90 shadow" />
          <button
            type="button"
            onClick={() => setAssigning(true)}
            aria-label="שיוך לקטגוריה או לתיקייה"
            className="inline-flex size-11 items-center justify-center rounded-full bg-white/90 text-xl shadow active:scale-90"
          >
            <span aria-hidden>📁</span>
          </button>
        </div>
      </div>

      <div className="space-y-5 px-4 pt-4">
        <header>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <SourceBadge type={r.source_type} />
            {r.categories.map((c) => (
              <button key={c} type="button" onClick={() => setAssigning(true)} className="rounded-full bg-brand-100 px-2 py-0.5 text-xs text-brand-900">
                {CATEGORY_EMOJI[c] && <span aria-hidden>{CATEGORY_EMOJI[c]} </span>}
                {c}
              </button>
            ))}
            {folders
              .filter((f) => r.folder_ids.includes(f.id))
              .map((f) => (
                <button key={f.id} type="button" onClick={() => setAssigning(true)} className="rounded-full bg-orange-100 px-2 py-0.5 text-xs text-orange-900">
                  <span aria-hidden>{f.emoji}</span> {f.name}
                </button>
              ))}
            {r.tags.map((t) => (
              <span key={t} className="text-xs text-stone-500">
                #{t}
              </span>
            ))}
          </div>
          <h1 className="text-2xl leading-tight font-bold">{r.title}</h1>
          <Meta recipe={r} />
          {r.description && <p className="mt-3 whitespace-pre-line text-stone-700">{r.description}</p>}
        </header>

        {r.source_url && (
          <div>
            <a href={r.source_url} target="_blank" rel="noopener noreferrer" className={`${btnSecondary} w-full`}>
              {r.source_type === 'tiktok' || r.source_type === 'instagram' ? '▶️' : '🔗'} {sourceButtonLabel(r.source_type)}
            </a>
            <p className="mt-1 text-center text-xs text-stone-500">
              קרדיט: המתכון במקור מהאתר <bdi dir="ltr">{host ?? 'קישור חיצוני'}</bdi>. כל הזכויות שמורות ליוצר/ת.
            </p>
          </div>
        )}
        {r.shared_from && (
          <p className="rounded-xl bg-brand-100/60 px-3 py-2 text-sm text-brand-900">
            🤝 {r.shared_by_name ? <>שותף איתך על ידי <bdi className="font-semibold">{r.shared_by_name}</bdi></> : 'נשמר ממתכון ששיתפו איתך'}
          </p>
        )}

        {r.ingredients.length > 0 && (
          <section className={card}>
            <div className="mb-1 flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">מרכיבים</h2>
              {buyable.length > 1 && (
                <button
                  type="button"
                  onClick={() => setChecked(allChecked ? new Set() : new Set(buyable))}
                  className="min-h-11 px-2 text-sm font-medium text-brand-700"
                >
                  {allChecked ? 'נקה בחירה' : 'בחר הכל'}
                </button>
              )}
            </div>
            <ServingsControl servings={servings} factor={factor} onChange={setScale} />
            <p className="mb-1 text-sm text-stone-500">סמנו מה חסר לכם בבית ונוסיף לרשימת הקניות.</p>
            <ul className="divide-y divide-stone-100">
              {shown.map((ing, i) =>
                isSectionRow(ing) ? (
                  <li key={i} className="pt-3 pb-1 font-semibold text-stone-700">
                    {ing.name}
                  </li>
                ) : (
                <li key={i}>
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 py-1">
                    <input
                      type="checkbox"
                      checked={checked.has(i)}
                      onChange={() => toggle(i)}
                      className="size-5 shrink-0 accent-brand-700"
                    />
                    <span className="min-w-0 flex-1 leading-snug break-words">
                      {ing.amount && <span className="font-semibold text-brand-900">{ing.amount} </span>}
                      {ing.name}
                    </span>
                  </label>
                </li>
                ),
              )}
            </ul>
            <div className="mt-3 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => addToShopping(true)}
                disabled={busy || checked.size === 0}
                className={`${btnPrimary} w-full`}
              >
                🛒 {checked.size === 0 ? 'סמנו מצרכים להוספה' : checked.size === 1 ? 'הוסף מצרך אחד לרשימת הקניות' : `הוסף ${checked.size} מצרכים לרשימת הקניות`}
              </button>
              <button type="button" onClick={() => addToShopping(false)} disabled={busy} className={`${btnSecondary} w-full`}>
                הוסף את כל המצרכים ({buyable.length})
              </button>
            </div>
          </section>
        )}

        {r.steps.length > 0 && (
          <section className={card}>
            <h2 className="mb-3 text-lg font-semibold">אופן ההכנה</h2>
            <ol className="space-y-4">
              {r.steps.map((s, i) => (
                <li key={i} className="flex gap-3">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-bold text-brand-900">
                    {i + 1}
                  </span>
                  <p className="flex-1 pt-0.5 whitespace-pre-line">{s}</p>
                </li>
              ))}
            </ol>
          </section>
        )}

        {(r.steps.length > 0 || r.ingredients.length > 0) && (
          <Link to={factor !== 1 ? `/cook/${r.id}?x=${factor}` : `/cook/${r.id}`} className={`${btnPrimary} min-h-14 w-full text-lg`}>
            👩‍🍳 מצב בישול
          </Link>
        )}

        <Notes recipe={r} onSaved={setRecipe} onError={() => show('שמירת ההערות נכשלה', { error: true })} />

        <div className="flex flex-wrap items-center gap-2 pb-4">
          <button type="button" onClick={remove} disabled={busy} className={`${btnDanger} ms-auto`}>
            🗑️ מחיקה
          </button>
        </div>
      </div>
      {assigning && (
        <AssignSheet
          recipe={r}
          onClose={() => setAssigning(false)}
          onSaved={(saved) => {
            setRecipe(saved)
            setAssigning(false)
            show('השיוך נשמר')
          }}
        />
      )}
      {toast}
    </article>
  )
}

const MULTIPLIERS = [0.5, 1, 1.5, 2, 3, 4]

/** "מנות: − 4 +" (or "כמות: − ×1 +" when the recipe has no servings); amounts follow. */
function ServingsControl({ servings, factor, onChange }: { servings: number | null; factor: number; onChange: (v: number) => void }) {
  const step = (dir: 1 | -1) => {
    if (servings !== null) return onChange(Math.min(100, Math.max(1, servings + dir)))
    const i = MULTIPLIERS.indexOf(factor)
    const next = MULTIPLIERS[Math.min(MULTIPLIERS.length - 1, Math.max(0, (i < 0 ? 1 : i) + dir))]
    onChange(next)
  }
  const label = servings !== null ? `${servings} מנות` : factor === 1 ? 'כמות רגילה' : `פי ${String(factor).replace('0.5', '½').replace('1.5', '1½')}`
  const atMin = servings !== null ? servings <= 1 : factor <= MULTIPLIERS[0]
  const atMax = servings !== null ? servings >= 100 : factor >= MULTIPLIERS[MULTIPLIERS.length - 1]
  const btn = 'flex size-11 items-center justify-center rounded-full border border-stone-300 bg-white text-2xl leading-none text-brand-700 disabled:opacity-30'
  return (
    <div className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-brand-50 px-3 py-1">
      <span className="text-sm text-stone-600">{servings !== null ? 'כמה מנות?' : 'להגדיל או להקטין?'}</span>
      <div className="flex items-center gap-2" role="group" aria-label="שינוי כמות">
        <button type="button" onClick={() => step(-1)} disabled={atMin} className={btn} aria-label="פחות">
          −
        </button>
        <span className="min-w-20 text-center font-semibold tabular-nums" aria-live="polite">
          {label}
        </span>
        <button type="button" onClick={() => step(1)} disabled={atMax} className={btn} aria-label="יותר">
          +
        </button>
      </div>
    </div>
  )
}

function Meta({ recipe: r }: { recipe: Recipe }) {
  const items = [
    r.servings != null && `🍽️ ${r.servings} מנות`,
    r.prep_minutes != null && `🔪 הכנה ${r.prep_minutes} דק׳`,
    r.cook_minutes != null && `🔥 בישול ${r.cook_minutes} דק׳`,
  ].filter(Boolean) as string[]
  if (items.length === 0) return null
  return (
    <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-stone-600">
      {items.map((t) => (
        <li key={t}>{t}</li>
      ))}
    </ul>
  )
}

/** Personal notes, editable right here without opening the full edit form. */
function Notes({ recipe, onSaved, onError }: { recipe: Recipe; onSaved: (r: Recipe) => void; onError: () => void }) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(recipe.notes ?? '')
  const [saving, setSaving] = useState(false)

  async function save() {
    setSaving(true)
    try {
      const notes = text.trim() || null
      onSaved(await updateRecipe(recipe.id, { notes }))
      setEditing(false)
    } catch {
      onError()
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className={card}>
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">הערות שלי</h2>
        {!editing && (
          <button
            type="button"
            className="min-h-11 px-2 text-sm text-brand-700"
            onClick={() => {
              setText(recipe.notes ?? '')
              setEditing(true)
            }}
          >
            {recipe.notes ? 'עריכה' : 'הוספה'}
          </button>
        )}
      </div>
      {editing ? (
        <div className="mt-2 space-y-2">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={LIMITS.notes}
            rows={4}
            autoFocus
            className={input}
            placeholder="למשל: פחות סוכר, לאפות 5 דקות יותר…"
          />
          <div className="flex gap-2">
            <button type="button" onClick={save} disabled={saving} className={btnPrimary}>
              שמירה
            </button>
            <button type="button" onClick={() => setEditing(false)} className={btnSecondary}>
              ביטול
            </button>
          </div>
        </div>
      ) : recipe.notes ? (
        <p className="mt-2 whitespace-pre-line text-stone-700">{recipe.notes}</p>
      ) : (
        <p className="mt-1 text-sm text-stone-500">אין הערות עדיין.</p>
      )}
    </section>
  )
}
