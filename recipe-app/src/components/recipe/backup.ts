// Track B. Pure parsing of the JSON backup file (Settings → export / import).
import type { Ingredient, Recipe, RecipeFolder, RecipeInput, ShoppingItem, SourceType } from '../../lib/types'
import { validateRecipe, dedupeTags } from './validate'

export interface BackupFile {
  app: 'recipe-app'
  version: 1
  exported_at: string
  recipes: Recipe[]
  shopping_items: ShoppingItem[]
  /** added with folders; older files have none */
  folders?: RecipeFolder[]
}

export interface ParsedBackup {
  recipes: { oldId: string | null; input: RecipeInput; oldFolderIds: string[] }[]
  folders: { oldId: string; name: string; emoji: string }[]
  shoppingItems: { text: string; checked: boolean; oldRecipeId: string | null }[]
  /** rows that were not valid and were left out */
  skipped: number
}

const SOURCE_TYPES: SourceType[] = ['manual', 'website', 'tiktok', 'instagram', 'other']
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null)
const int = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) ? v : null)
const strArr = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])

function toIngredients(v: unknown): Ingredient[] {
  if (!Array.isArray(v)) return []
  return v.flatMap((i): Ingredient[] => {
    if (typeof i === 'string') return i.trim() ? [{ name: i.trim() }] : []
    if (!isObj(i) || typeof i.name !== 'string' || !i.name.trim()) return []
    const amount = str(i.amount)?.trim()
    return [amount ? { name: i.name.trim(), amount } : { name: i.name.trim() }]
  })
}

/** Builds a RecipeInput from one exported recipe; null when it isn't usable. */
export function recipeFromBackup(raw: unknown, userId: string): RecipeInput | null {
  if (!isObj(raw)) return null
  const title = str(raw.title)?.trim()
  if (!title) return null
  const type = str(raw.source_type) as SourceType | null
  const image = str(raw.image_path)
  const input: RecipeInput = {
    title,
    source_type: type && SOURCE_TYPES.includes(type) ? type : 'manual',
    source_url: str(raw.source_url) || null,
    // Only this account's own images are readable; another account's path would be a broken image.
    image_path: image && image.startsWith(`${userId}/`) ? image : null,
    description: str(raw.description) || null,
    ingredients: toIngredients(raw.ingredients),
    steps: strArr(raw.steps).map((s) => s.trim()).filter(Boolean),
    servings: int(raw.servings),
    prep_minutes: int(raw.prep_minutes),
    cook_minutes: int(raw.cook_minutes),
    // Files from before several categories had one `category`.
    categories: dedupeTags(Array.isArray(raw.categories) ? strArr(raw.categories) : [str(raw.category) ?? '']),
    // Folders get new ids on import: importAll maps them.
    folder_ids: [],
    tags: dedupeTags(strArr(raw.tags)),
    notes: str(raw.notes) || null,
    is_favorite: raw.is_favorite === true,
    // The original may not exist (or not be readable) in this account; the FK would reject it.
    shared_from: null,
  }
  return Object.keys(validateRecipe(input)).length === 0 ? input : null
}

export function parseBackup(json: unknown, userId: string): ParsedBackup {
  if (!isObj(json) || json.app !== 'recipe-app' || !Array.isArray(json.recipes))
    throw new Error('הקובץ הזה אינו קובץ גיבוי של המתכונים שלי.')
  if (typeof json.version === 'number' && json.version > 1)
    throw new Error('קובץ הגיבוי נוצר בגרסה חדשה יותר של האפליקציה. עדכן את האפליקציה ונסה שוב.')

  let skipped = 0
  const recipes: ParsedBackup['recipes'] = []
  for (const raw of json.recipes) {
    const input = recipeFromBackup(raw, userId)
    if (!input) {
      skipped++
      continue
    }
    recipes.push({ oldId: isObj(raw) ? str(raw.id) : null, input, oldFolderIds: isObj(raw) ? strArr(raw.folder_ids) : [] })
  }

  const shoppingItems: ParsedBackup['shoppingItems'] = []
  for (const raw of Array.isArray(json.shopping_items) ? json.shopping_items : []) {
    const text = isObj(raw) ? str(raw.text)?.trim() : null
    if (!isObj(raw) || !text || text.length > 300) {
      skipped++
      continue
    }
    shoppingItems.push({ text, checked: raw.checked === true, oldRecipeId: str(raw.recipe_id) })
  }
  const folders: ParsedBackup['folders'] = []
  for (const raw of Array.isArray(json.folders) ? json.folders : []) {
    const name = isObj(raw) ? str(raw.name)?.trim() : null
    const oldId = isObj(raw) ? str(raw.id) : null
    if (!name || !oldId || name.length > 40) continue
    const emoji = isObj(raw) ? str(raw.emoji) : null
    folders.push({ oldId, name, emoji: emoji && emoji.length <= 16 ? emoji : '📁' })
  }
  return { recipes, shoppingItems, folders, skipped }
}

/** File name like "recipes-backup-2026-12-15.json". */
export const backupFileName = (d = new Date()) => `recipes-backup-${d.toISOString().slice(0, 10)}.json`
