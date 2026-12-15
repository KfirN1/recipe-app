// What the Shopping page draws: items with the same name merged into one line
// ("חלב ×2", "קמח · 2 כוסות + 1 כוס"), grouped by supermarket department or by recipe.
// Pure: tested in lines.test.ts.
import type { ShoppingItemWithRecipe } from '../../lib/api/shopping'
import { splitIngredient } from '../../../../supabase/functions/import-recipe/parse.ts'
import { normalizeIngredient } from '../../lib/ingredients'
import { aisleOf, aisleOrder } from './aisles'
import { GENERAL_GROUP, sortItems } from './list'

export type GroupMode = 'aisle' | 'recipe'

export interface ShoppingLine {
  key: string
  items: ShoppingItemWithRecipe[]
  name: string
  /** "2 כוסות + 1 כוס", "×2", or '' */
  detail: string
  checked: boolean
  /** the recipes these items came from */
  recipes: { id: string; title: string }[]
  /** who added them (user ids, no duplicates) */
  addedBy: string[]
}

export interface LineGroup {
  key: string
  title: string
  emoji: string
  recipeId: string | null
  lines: ShoppingLine[]
  done: boolean
}

/** "2 כוסות קמח." → { name: "קמח", amount: "2 כוסות" } */
export function splitItemText(text: string): { name: string; amount?: string } {
  const s = splitIngredient(text)
  if (!s.amount) {
    // A unit with no number counts as one: "כוס קמח", "קורט מלח".
    const m = (s.name || text).trim().match(LOOSE_UNIT_RE)
    if (m) return { amount: m[1], name: m[2] }
  }
  return normalizeIngredient({ name: s.name || text.trim(), amount: s.amount })
}

const LOOSE_UNIT_RE = /^(כוס|כף|כפית|קורט|קמצוץ|חופן|צרור|שן|פחית|קופסה|חבילה|שקית)\s+(.+)$/

/** Same thing to buy: case, spaces, punctuation and notes in parentheses don't matter. */
export function mergeKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/[.,;:!?"'׳״]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function detailOf(amounts: string[], count: number): string {
  if (amounts.length === 0) return count > 1 ? `×${count}` : ''
  const rest = count - amounts.length
  return rest > 0 ? `${amounts.join(' + ')} + ${rest}` : amounts.join(' + ')
}

/** Merges items with the same name and the same checked state. Keeps first-added order. */
export function buildLines(items: ShoppingItemWithRecipe[]): ShoppingLine[] {
  const lines = new Map<string, { line: ShoppingLine; amounts: string[] }>()
  for (const item of [...items].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    const { name, amount } = splitItemText(item.text)
    const key = `${item.checked ? 1 : 0}:${mergeKey(name) || item.id}`
    let entry = lines.get(key)
    if (!entry) {
      entry = { line: { key, items: [], name, detail: '', checked: item.checked, recipes: [], addedBy: [] }, amounts: [] }
      lines.set(key, entry)
    }
    const { line, amounts } = entry
    line.items.push(item)
    if (amount) amounts.push(amount)
    if (item.recipe_id && !line.recipes.some((r) => r.id === item.recipe_id))
      line.recipes.push({ id: item.recipe_id, title: item.recipe_title?.trim() || 'מתכון' })
    if (item.added_by && !line.addedBy.includes(item.added_by)) line.addedBy.push(item.added_by)
    line.detail = detailOf(amounts, line.items.length)
  }
  return [...lines.values()].map((e) => e.line)
}

const sortLines = (lines: ShoppingLine[]) =>
  [...lines].sort((a, b) => Number(a.checked) - Number(b.checked) || a.items[0].created_at.localeCompare(b.items[0].created_at))

function finish(groups: LineGroup[], rank: (g: LineGroup) => number): LineGroup[] {
  const list = groups.map((g) => ({ ...g, lines: sortLines(g.lines), done: g.lines.every((l) => l.checked) }))
  return list.sort((a, b) => Number(a.done) - Number(b.done) || rank(a) - rank(b))
}

/** By supermarket department, in walking order; done departments sink to the bottom. */
export function groupByAisle(items: ShoppingItemWithRecipe[]): LineGroup[] {
  const groups = new Map<string, LineGroup>()
  for (const line of buildLines(items)) {
    const aisle = aisleOf(line.name)
    let g = groups.get(aisle.key)
    if (!g) {
      g = { key: aisle.key, title: aisle.title, emoji: aisle.emoji, recipeId: null, lines: [], done: false }
      groups.set(aisle.key, g)
    }
    g.lines.push(line)
  }
  return finish([...groups.values()], (g) => aisleOrder(g.key))
}

/** By source recipe, "כללי" first; same-name items merge inside a recipe only. */
export function groupByRecipe(items: ShoppingItemWithRecipe[]): LineGroup[] {
  const byRecipe = new Map<string, ShoppingItemWithRecipe[]>()
  for (const item of sortItems(items)) {
    const key = item.recipe_id ?? 'general'
    byRecipe.set(key, [...(byRecipe.get(key) ?? []), item])
  }
  const firstAdded = (list: ShoppingItemWithRecipe[]) => list.reduce((m, i) => (i.created_at < m ? i.created_at : m), list[0].created_at)
  const order = [...byRecipe.entries()].sort((a, b) => firstAdded(a[1]).localeCompare(firstAdded(b[1])))
  const groups: LineGroup[] = order.map(([key, list]) => ({
    key,
    title: key === 'general' ? GENERAL_GROUP : list[0].recipe_title?.trim() || 'מתכון',
    emoji: key === 'general' ? '🛒' : '🍽️',
    recipeId: key === 'general' ? null : key,
    lines: buildLines(list),
    done: false,
  }))
  const index = new Map(groups.map((g, i) => [g.key, i]))
  return finish(groups, (g) => (g.recipeId === null ? -1 : index.get(g.key)!))
}

export const groupLines = (items: ShoppingItemWithRecipe[], mode: GroupMode) =>
  mode === 'aisle' ? groupByAisle(items) : groupByRecipe(items)
