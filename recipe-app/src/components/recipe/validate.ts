// Track B. Pure recipe form model and validation. Limits mirror the CHECK constraints in
// supabase/migrations/20261215000000_init.sql; the "app" limits keep rows sane where the DB has none.
import type { Ingredient, RecipeInput, SourceType } from '../../lib/types'
import { emptyRecipe } from '../../lib/types'
import { inferSourceType } from './source'

export const LIMITS = {
  // database
  title: 200,
  sourceUrl: 2000,
  imagePath: 300,
  description: 5000,
  notes: 10000,
  category: 50,
  categories: 20,
  servings: [1, 1000],
  minutes: [0, 10000],
  // app (shopping_items.text is max 300, so "amount name" must fit)
  ingredientName: 200,
  ingredientAmount: 90,
  ingredients: 200,
  step: 2000,
  steps: 100,
  tag: 40,
  tags: 30,
} as const

/** What the edit form holds: numbers as strings so the inputs can be empty or half-typed. */
export interface RecipeForm {
  title: string
  categories: string[]
  folder_ids: string[]
  tags: string[]
  servings: string
  prep_minutes: string
  cook_minutes: string
  description: string
  ingredients: Ingredient[]
  steps: string[]
  notes: string
  source_url: string
  source_type: SourceType
  image_path: string | null
  is_favorite: boolean
  shared_from: string | null
}

export type FormErrors = Partial<Record<keyof RecipeForm | 'form', string>>

const numStr = (n: number | null | undefined) => (n == null ? '' : String(n))

export function formFromRecipe(r: Partial<RecipeInput> = {}): RecipeForm {
  const base = { ...emptyRecipe(), ...r }
  return {
    title: base.title ?? '',
    categories: [...(base.categories ?? [])],
    folder_ids: [...(base.folder_ids ?? [])],
    tags: [...(base.tags ?? [])],
    servings: numStr(base.servings),
    prep_minutes: numStr(base.prep_minutes),
    cook_minutes: numStr(base.cook_minutes),
    description: base.description ?? '',
    ingredients: (base.ingredients ?? []).map((i) => ({ name: i.name ?? '', amount: i.amount ?? '' })),
    steps: [...(base.steps ?? [])],
    notes: base.notes ?? '',
    source_url: base.source_url ?? '',
    source_type: base.source_type ?? 'manual',
    image_path: base.image_path ?? null,
    is_favorite: base.is_favorite ?? false,
    shared_from: base.shared_from ?? null,
  }
}

const blankToNull = (s: string | null | undefined) => {
  const t = (s ?? '').trim()
  return t === '' ? null : t
}

/** "12", " 12 ", "١٢" style digits are not expected; accept plain ASCII integers only. */
function parseIntField(s: string): number | null | 'bad' {
  const t = s.trim()
  if (t === '') return null
  if (!/^\d+$/.test(t)) return 'bad'
  return Number(t)
}

/** Validates a RecipeInput against the DB and app limits. Empty object = valid. */
export function validateRecipe(r: RecipeInput): FormErrors {
  const e: FormErrors = {}
  const title = r.title.trim()
  if (!title) e.title = 'חובה לתת שם למתכון'
  else if (title.length > LIMITS.title) e.title = `שם המתכון ארוך מדי (עד ${LIMITS.title} תווים)`

  if (r.source_url != null) {
    if (!/^https?:\/\//i.test(r.source_url)) e.source_url = 'הקישור צריך להתחיל ב־https://'
    else if (r.source_url.length > LIMITS.sourceUrl) e.source_url = 'הקישור ארוך מדי'
  }
  if (r.image_path != null && r.image_path.length > LIMITS.imagePath) e.form = 'נתיב התמונה ארוך מדי'
  if (r.description != null && r.description.length > LIMITS.description)
    e.description = `התיאור ארוך מדי (עד ${LIMITS.description} תווים)`
  if (r.notes != null && r.notes.length > LIMITS.notes) e.notes = `ההערות ארוכות מדי (עד ${LIMITS.notes} תווים)`
  if (r.categories.length > LIMITS.categories) e.categories = `עד ${LIMITS.categories} קטגוריות`
  else if (r.categories.some((c) => c.length > LIMITS.category)) e.categories = 'שם הקטגוריה ארוך מדי'

  const [sMin, sMax] = LIMITS.servings
  if (r.servings != null && (!Number.isInteger(r.servings) || r.servings < sMin || r.servings > sMax))
    e.servings = `מספר מנות בין ${sMin} ל־${sMax}`
  const [mMin, mMax] = LIMITS.minutes
  const badMinutes = (n: number | null) => n != null && (!Number.isInteger(n) || n < mMin || n > mMax)
  if (badMinutes(r.prep_minutes)) e.prep_minutes = `דקות בין ${mMin} ל־${mMax}`
  if (badMinutes(r.cook_minutes)) e.cook_minutes = `דקות בין ${mMin} ל־${mMax}`

  if (r.ingredients.length > LIMITS.ingredients) e.ingredients = `עד ${LIMITS.ingredients} מרכיבים`
  else if (r.ingredients.some((i) => !i.name.trim())) e.ingredients = 'לכל מרכיב עם כמות צריך גם שם'
  else if (r.ingredients.some((i) => i.name.length > LIMITS.ingredientName || (i.amount ?? '').length > LIMITS.ingredientAmount))
    e.ingredients = `שם מרכיב עד ${LIMITS.ingredientName} תווים, כמות עד ${LIMITS.ingredientAmount}`

  if (r.steps.length > LIMITS.steps) e.steps = `עד ${LIMITS.steps} שלבים`
  else if (r.steps.some((s) => s.length > LIMITS.step)) e.steps = `כל שלב עד ${LIMITS.step} תווים`

  if (r.tags.length > LIMITS.tags) e.tags = `עד ${LIMITS.tags} תגיות`
  else if (r.tags.some((t) => t.length > LIMITS.tag)) e.tags = `כל תגית עד ${LIMITS.tag} תווים`
  return e
}

/** Turns the form into a RecipeInput (trimmed, empty rows dropped) and validates it. */
export function parseRecipeForm(f: RecipeForm): { input: RecipeInput; errors: FormErrors } {
  const errors: FormErrors = {}
  const nums = {
    servings: parseIntField(f.servings),
    prep_minutes: parseIntField(f.prep_minutes),
    cook_minutes: parseIntField(f.cook_minutes),
  }
  for (const [k, v] of Object.entries(nums)) if (v === 'bad') errors[k as keyof typeof nums] = 'רק מספר שלם'
  const num = (v: number | null | 'bad') => (v === 'bad' ? null : v)

  const source_url = blankToNull(f.source_url)
  const source_type = sourceTypeFor(source_url, f.source_type)

  const input: RecipeInput = {
    title: f.title.trim(),
    source_type,
    source_url,
    image_path: f.image_path,
    description: blankToNull(f.description),
    ingredients: f.ingredients
      .map((i) => ({ name: i.name.trim(), amount: (i.amount ?? '').trim() }))
      .filter((i) => i.name || i.amount)
      .map((i) => (i.amount ? i : { name: i.name })),
    steps: f.steps.map((s) => s.trim()).filter(Boolean),
    servings: num(nums.servings),
    prep_minutes: num(nums.prep_minutes),
    cook_minutes: num(nums.cook_minutes),
    categories: dedupeTags(f.categories),
    folder_ids: [...new Set(f.folder_ids)],
    tags: dedupeTags(f.tags),
    notes: blankToNull(f.notes),
    is_favorite: f.is_favorite,
    shared_from: f.shared_from,
  }
  return { input, errors: { ...validateRecipe(input), ...errors } }
}

/** The link decides the type (TikTok / Instagram / site); no link means the user's own recipe. */
export function sourceTypeFor(url: string | null, current: SourceType): SourceType {
  if (!url) return 'manual'
  const inferred = inferSourceType(url)
  return inferred === 'website' && current === 'other' ? 'other' : inferred
}

/** Trim, drop a leading "#", remove blanks and duplicates (keeps first spelling). */
export function dedupeTags(tags: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of tags) {
    const t = raw.trim().replace(/^#+/, '').trim()
    if (!t || seen.has(t)) continue
    seen.add(t)
    out.push(t)
  }
  return out
}

/** Splits typed tag text on commas / Hebrew commas / newlines. */
export const splitTags = (s: string) => s.split(/[,،\n]/)

/** Move item at index `from` by `delta` (-1 up, +1 down). Returns a new array. */
export function move<T>(arr: T[], from: number, delta: number): T[] {
  const to = from + delta
  if (to < 0 || to >= arr.length) return arr
  const next = [...arr]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}
