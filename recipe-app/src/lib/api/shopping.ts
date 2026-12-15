import { supabase, unwrap } from '../supabase'
import type { Ingredient, ShoppingItem } from '../types'

export async function listItems(): Promise<ShoppingItem[]> {
  return unwrap(await supabase.from('shopping_items').select('*').order('created_at'))
}

/** Used by RecipeView ("add to shopping list") and by the Shopping page. */
export async function addItems(texts: string[], recipeId: string | null = null): Promise<ShoppingItem[]> {
  const rows = texts.map((text) => text.trim()).filter(Boolean).map((text) => ({ text, recipe_id: recipeId }))
  if (rows.length === 0) return []
  return unwrap(await supabase.from('shopping_items').insert(rows).select())
}

export const ingredientText = (i: Ingredient) => (i.amount ? `${i.amount} ${i.name}` : i.name)

/** "לבצק:" / "לרוטב:" rows from imported captions: a heading inside the ingredients list, not something to buy. */
export const isSectionRow = (i: Ingredient) => !i.amount && i.name.trim().endsWith(':')

export async function setChecked(id: string, checked: boolean): Promise<void> {
  unwrap(await supabase.from('shopping_items').update({ checked }).eq('id', id))
}

export async function deleteItem(id: string): Promise<void> {
  unwrap(await supabase.from('shopping_items').delete().eq('id', id))
}

export async function clearChecked(): Promise<void> {
  unwrap(await supabase.from('shopping_items').delete().eq('checked', true))
}

/** A shopping item plus the title of the recipe it came from (null for manual items or a deleted recipe). */
export type ShoppingItemWithRecipe = ShoppingItem & { recipe_title: string | null }

/** The Shopping page list: items with their recipe title, through the recipe_id foreign key. */
export async function listItemsWithRecipe(): Promise<ShoppingItemWithRecipe[]> {
  const rows = unwrap(
    await supabase.from('shopping_items').select('*, recipes(title)').order('created_at'),
  ) as unknown as (ShoppingItem & { recipes: { title: string } | null })[]
  return rows.map(({ recipes, ...item }) => ({ ...item, recipe_title: recipes?.title ?? null }))
}
