import type { RecipeShare, SharedRecipeView } from '../types'

// Track A owns this file.

/** Creates (or returns the active) share link for one of my recipes. */
export async function createShare(_recipeId: string): Promise<RecipeShare> {
  throw new Error('not implemented yet (track A)')
}

export async function revokeShare(_token: string): Promise<void> {
  throw new Error('not implemented yet (track A)')
}

export async function getShared(_token: string): Promise<SharedRecipeView> {
  throw new Error('not implemented yet (track A)')
}

/** Copies a shared recipe (and its image) into my book; returns the new recipe id. */
export async function saveSharedCopy(_token: string): Promise<string> {
  throw new Error('not implemented yet (track A)')
}

export const shareLink = (token: string) => `${location.origin}${import.meta.env.BASE_URL}#/s/${token}`
