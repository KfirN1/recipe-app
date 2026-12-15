import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase, unwrap } from '../supabase'
import type { RecipeShare, SharedRecipeView } from '../types'

// Track A owns this file.
// Owners manage recipe_shares directly (RLS: owner only). Recipients go through the "share"
// Edge Function, which reads other users' recipes by token with the service role.

/** The active (not revoked) share link of one of my recipes, if any. */
export async function getActiveShare(recipeId: string): Promise<RecipeShare | null> {
  const rows = unwrap(
    await supabase
      .from('recipe_shares')
      .select('*')
      .eq('recipe_id', recipeId)
      .is('revoked_at', null)
      .order('created_at', { ascending: false })
      .limit(1),
  )
  return (rows[0] as RecipeShare | undefined) ?? null
}

/** Creates (or returns the active) share link for one of my recipes. */
export async function createShare(recipeId: string): Promise<RecipeShare> {
  const active = await getActiveShare(recipeId)
  if (active) return active
  return unwrap(await supabase.from('recipe_shares').insert({ recipe_id: recipeId }).select().single()) as RecipeShare
}

export async function revokeShare(token: string): Promise<void> {
  unwrap(await supabase.from('recipe_shares').update({ revoked_at: new Date().toISOString() }).eq('token', token))
}

/** Thrown when the link is unknown or revoked. */
export class ShareNotFoundError extends Error {
  constructor() {
    super('הקישור לא קיים או שהשיתוף בוטל.')
  }
}

async function shareError(error: unknown): Promise<Error> {
  if (error instanceof FunctionsHttpError) {
    const res = error.context as Response
    if (res.status === 404) return new ShareNotFoundError()
    if (res.status === 401) return new Error('פג תוקף החיבור. רעננו את האפליקציה ונסו שוב.')
    return new Error('משהו השתבש בשרת. נסו שוב בעוד רגע.')
  }
  return new Error('אין חיבור לשרת. בדקו את האינטרנט ונסו שוב.')
}

export async function getShared(token: string): Promise<SharedRecipeView> {
  const { data, error } = await supabase.functions.invoke<SharedRecipeView>(`share?token=${encodeURIComponent(token)}`, {
    method: 'GET',
  })
  if (error || !data) throw await shareError(error)
  return data
}

/** Copies a shared recipe (and its image) into my book; returns the new recipe id. */
export async function saveSharedCopy(token: string): Promise<string> {
  const { data, error } = await supabase.functions.invoke<{ id: string }>('share', { body: { token } })
  if (error || !data?.id) throw await shareError(error)
  return data.id
}

export const shareLink = (token: string) => `${location.origin}${import.meta.env.BASE_URL}#/s/${token}`
