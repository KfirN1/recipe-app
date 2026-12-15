// Shopping list grouping, ordering and share text. Pure: tested in list.test.ts.
import type { ShoppingItemWithRecipe } from '../../lib/api/shopping'

export const GENERAL_GROUP = 'כללי'

export interface ShoppingGroup {
  /** recipe id, or "general" */
  key: string
  title: string
  recipeId: string | null
  items: ShoppingItemWithRecipe[]
  /** every item in the group is checked */
  done: boolean
}

const byCreated = (a: { created_at: string }, b: { created_at: string }) => a.created_at.localeCompare(b.created_at)

/** Unchecked items first, then checked ones (struck through at the bottom); oldest first inside each. */
export function sortItems(items: ShoppingItemWithRecipe[]): ShoppingItemWithRecipe[] {
  return [...items].sort((a, b) => Number(a.checked) - Number(b.checked) || byCreated(a, b))
}

/**
 * Groups by source recipe. Items with no recipe go under "כללי", which comes first.
 * Recipe groups keep the order their first item was added; fully checked groups sink to the bottom.
 */
export function groupItems(items: ShoppingItemWithRecipe[]): ShoppingGroup[] {
  const groups = new Map<string, ShoppingGroup>()
  for (const item of [...items].sort(byCreated)) {
    const key = item.recipe_id ?? 'general'
    let group = groups.get(key)
    if (!group) {
      const title = item.recipe_id ? item.recipe_title?.trim() || 'מתכון' : GENERAL_GROUP
      group = { key, title, recipeId: item.recipe_id, items: [], done: false }
      groups.set(key, group)
    }
    group.items.push(item)
  }
  const list = [...groups.values()].map((g) => ({ ...g, items: sortItems(g.items), done: g.items.every((i) => i.checked) }))
  const rank = (g: ShoppingGroup) => (g.done ? 2 : 0) + (g.recipeId === null ? 0 : 1)
  // Array.prototype.sort is stable, so the insertion order is kept inside each rank.
  return list.sort((a, b) => rank(a) - rank(b))
}

/** Plain-text list for WhatsApp etc. Only what is still left to buy. */
export function buildShareText(items: ShoppingItemWithRecipe[]): string {
  const groups = groupItems(items.filter((i) => !i.checked))
  if (groups.length === 0) return ''
  const onlyGeneral = groups.length === 1 && groups[0].recipeId === null
  const blocks = groups.map((g) => {
    const lines = g.items.map((i) => `• ${i.text}`)
    return onlyGeneral ? lines.join('\n') : `${g.title}:\n${lines.join('\n')}`
  })
  return `🛒 רשימת קניות\n\n${blocks.join('\n\n')}`
}

/** Splits pasted text into items: one per line, bullets stripped. */
export function splitInput(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[•\-*·]|\d+[.)])\s*/, '').trim())
    .filter(Boolean)
}
