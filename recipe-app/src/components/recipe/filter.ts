// Track B. Pure, client-side recipe search and filters for the Home page.
import type { Recipe } from '../../lib/types'

export interface RecipeFilter {
  query: string
  category: string | null
  /** id of one of my folders */
  folder: string | null
  tag: string | null
  favoritesOnly: boolean
}

export const emptyFilter = (): RecipeFilter => ({ query: '', category: null, folder: null, tag: null, favoritesOnly: false })

/** Lower-case, drop Hebrew niqqud/cantillation and punctuation-ish quotes, collapse spaces. */
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/[֑-ׇ]/g, '')
    .replace(/["'״׳`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

type Searchable = Pick<Recipe, 'title' | 'tags' | 'ingredients' | 'categories' | 'folder_ids' | 'is_favorite'>

/** Text that the search box looks at: title, tags, ingredient names and categories. */
export function searchText(r: Searchable): string {
  return normalize([r.title, ...r.categories, ...r.tags, ...r.ingredients.map((i) => i.name)].join(' \n '))
}

/**
 * Every word of the query must appear somewhere (AND). Category, folder, tag and favorites narrow further.
 * Pass a precomputed index (from `searchText`) to keep typing fast with hundreds of recipes.
 */
export function filterRecipes<T extends Searchable>(recipes: T[], f: RecipeFilter, index?: Map<T, string>): T[] {
  const words = normalize(f.query).split(' ').filter(Boolean)
  return recipes.filter((r) => {
    if (f.favoritesOnly && !r.is_favorite) return false
    if (f.category && !r.categories.includes(f.category)) return false
    if (f.folder && !r.folder_ids.includes(f.folder)) return false
    if (f.tag && !r.tags.includes(f.tag)) return false
    if (words.length === 0) return true
    const text = index?.get(r) ?? searchText(r)
    return words.every((w) => text.includes(w))
  })
}

/** All tags in use, most used first, then alphabetical (Hebrew collation). */
export function allTags(recipes: Pick<Recipe, 'tags'>[]): string[] {
  const counts = new Map<string, number>()
  for (const r of recipes) for (const t of r.tags) counts.set(t, (counts.get(t) ?? 0) + 1)
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'he')).map(([t]) => t)
}
