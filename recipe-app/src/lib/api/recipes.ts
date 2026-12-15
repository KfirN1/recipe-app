import { supabase, unwrap, IMAGE_BUCKET } from '../supabase'
import type { Recipe, RecipeInput } from '../types'

// RLS limits every query to the signed-in user's rows; user_id defaults to auth.uid() in the database.

export async function listRecipes(): Promise<Recipe[]> {
  return unwrap(await supabase.from('recipes').select('*').order('updated_at', { ascending: false }))
}

export async function getRecipe(id: string): Promise<Recipe> {
  return unwrap(await supabase.from('recipes').select('*').eq('id', id).single())
}

export async function createRecipe(input: RecipeInput): Promise<Recipe> {
  return unwrap(await supabase.from('recipes').insert(input).select().single())
}

export async function updateRecipe(id: string, patch: Partial<RecipeInput>): Promise<Recipe> {
  return unwrap(await supabase.from('recipes').update(patch).eq('id', id).select().single())
}

export async function deleteRecipe(recipe: Pick<Recipe, 'id' | 'image_path'>): Promise<void> {
  if (recipe.image_path) await supabase.storage.from(IMAGE_BUCKET).remove([recipe.image_path])
  unwrap(await supabase.from('recipes').delete().eq('id', recipe.id))
}

/** Signed URL for a private image (1 hour). */
export async function imageUrl(path: string | null): Promise<string | null> {
  if (!path) return null
  const { data } = await supabase.storage.from(IMAGE_BUCKET).createSignedUrl(path, 3600)
  return data?.signedUrl ?? null
}
