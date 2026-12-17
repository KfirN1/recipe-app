// Track B owns this file (new): the user's own recipe folders ("מתכונים לילד").
// A recipe lists its folders in recipes.folder_ids; deleting a folder takes it out of every
// recipe in the database (trigger), and the recipes stay.
import { supabase, unwrap } from '../supabase'
import type { Recipe, RecipeFolder } from '../types'

export const FOLDER_NAME_MAX = 40
export const FOLDER_EMOJIS = ['📁', '🧒', '🕯️', '🎂', '🥪', '🏕️', '💪', '⏱️', '❤️', '🎉', '🍷', '🌶️', '🥗', '👵', '🍱', '⭐']

export async function listFolders(): Promise<RecipeFolder[]> {
  return unwrap(await supabase.from('recipe_folders').select('*').order('created_at'))
}

export async function createFolder(name: string, emoji: string): Promise<RecipeFolder> {
  return unwrap(await supabase.from('recipe_folders').insert({ name: name.trim(), emoji }).select().single())
}

export async function updateFolder(id: string, patch: Partial<Pick<RecipeFolder, 'name' | 'emoji'>>): Promise<RecipeFolder> {
  const p = patch.name != null ? { ...patch, name: patch.name.trim() } : patch
  return unwrap(await supabase.from('recipe_folders').update(p).eq('id', id).select().single())
}

/** Deletes the folder only; its recipes stay (the database takes the folder out of them). */
export async function deleteFolder(id: string): Promise<void> {
  unwrap(await supabase.from('recipe_folders').delete().eq('id', id))
}

/** Sets a recipe's folders and categories (Home keeps its order: this is not an edit of the recipe). */
export async function setRecipeGrouping(
  id: string,
  patch: Partial<Pick<Recipe, 'folder_ids' | 'categories'>>,
): Promise<Recipe> {
  return unwrap(await supabase.from('recipes').update(patch).eq('id', id).select().single())
}

/** Adds a folder to several recipes (the "add recipes now" list of a new folder). */
export async function addRecipesToFolder(folderId: string, recipes: Pick<Recipe, 'id' | 'folder_ids'>[]): Promise<void> {
  await Promise.all(
    recipes
      .filter((r) => !r.folder_ids.includes(folderId))
      .map((r) => setRecipeGrouping(r.id, { folder_ids: [...r.folder_ids, folderId] })),
  )
}
