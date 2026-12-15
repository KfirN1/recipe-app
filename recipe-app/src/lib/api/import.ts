import type { RecipeDraft } from '../types'

// Track A owns this file.

/** Calls the import-recipe Edge Function and returns a draft to review. */
export async function importFromUrl(_url: string): Promise<RecipeDraft> {
  throw new Error('not implemented yet (track A)')
}
