import { supabase, unwrap, IMAGE_BUCKET } from '../supabase'
import type { Recipe, RecipeInput } from '../types'

// Track B owns this file.
// RLS limits every query to the signed-in user's rows; user_id defaults to auth.uid() in the database.

export async function listRecipes(): Promise<Recipe[]> {
  return unwrap(await supabase.from('recipes').select('*').order('updated_at', { ascending: false }))
}

/** Thrown by getRecipe when the recipe doesn't exist or isn't mine (RLS hides it). */
export class RecipeNotFoundError extends Error {
  constructor() {
    super('recipe not found')
    this.name = 'RecipeNotFoundError'
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function getRecipe(id: string): Promise<Recipe> {
  if (!UUID_RE.test(id)) throw new RecipeNotFoundError()
  const row = unwrap(await supabase.from('recipes').select('*').eq('id', id).maybeSingle())
  if (!row) throw new RecipeNotFoundError()
  return row
}

export async function createRecipe(input: RecipeInput): Promise<Recipe> {
  return unwrap(await supabase.from('recipes').insert(input).select().single())
}

export async function updateRecipe(id: string, patch: Partial<RecipeInput>): Promise<Recipe> {
  return unwrap(await supabase.from('recipes').update(patch).eq('id', id).select().single())
}

export async function deleteRecipe(recipe: Pick<Recipe, 'id' | 'image_path'>): Promise<void> {
  unwrap(await supabase.from('recipes').delete().eq('id', recipe.id))
  // Delete the row first: if this fails, the recipe still has its picture.
  if (recipe.image_path) await removeImages([recipe.image_path])
}

export async function setFavorite(id: string, is_favorite: boolean): Promise<Recipe> {
  return updateRecipe(id, { is_favorite })
}

/** Bulk insert (JSON import). Pass client-made ids if you need to map old ids to new ones. */
export async function createRecipes(inputs: (RecipeInput & { id?: string })[]): Promise<Recipe[]> {
  if (inputs.length === 0) return []
  return unwrap(await supabase.from('recipes').insert(inputs).select())
}

/** Removes images from storage (e.g. the old one after a recipe's photo is replaced). Best effort. */
export async function removeImages(paths: string[]): Promise<void> {
  const list = paths.filter(Boolean)
  if (list.length === 0) return
  await supabase.storage.from(IMAGE_BUCKET).remove(list)
  for (const p of list) urlCache.delete(p)
}

// Signed URLs live 1 hour; reuse them for 50 minutes so going back to Home doesn't re-sign everything
// (and the service worker's image cache, keyed by URL, keeps hitting).
const URL_TTL_SECONDS = 3600
const urlCache = new Map<string, { url: string; expires: number }>()

function cached(path: string): string | null {
  const hit = urlCache.get(path)
  return hit && hit.expires > Date.now() ? hit.url : null
}

/** Signed URL for a private image (1 hour). */
export async function imageUrl(path: string | null): Promise<string | null> {
  if (!path) return null
  const hit = cached(path)
  if (hit) return hit
  const { data } = await supabase.storage.from(IMAGE_BUCKET).createSignedUrl(path, URL_TTL_SECONDS)
  if (!data?.signedUrl) return null
  urlCache.set(path, { url: data.signedUrl, expires: Date.now() + (URL_TTL_SECONDS - 600) * 1000 })
  return data.signedUrl
}

/** Signed URLs for many images in one request (Home grid). Missing/failed paths are left out. */
export async function imageUrls(paths: (string | null)[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {}
  const todo: string[] = []
  for (const p of new Set(paths)) {
    if (!p) continue
    const hit = cached(p)
    if (hit) out[p] = hit
    else todo.push(p)
  }
  if (todo.length === 0) return out
  const { data } = await supabase.storage.from(IMAGE_BUCKET).createSignedUrls(todo, URL_TTL_SECONDS)
  const expires = Date.now() + (URL_TTL_SECONDS - 600) * 1000
  for (const row of data ?? []) {
    if (row.path && row.signedUrl && !row.error) {
      out[row.path] = row.signedUrl
      urlCache.set(row.path, { url: row.signedUrl, expires })
    }
  }
  return out
}
