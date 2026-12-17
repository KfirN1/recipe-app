// Shared data contract. Every track builds on these types.
// Matches supabase/migrations/20261215000000_init.sql — change both together.

export type SourceType = 'manual' | 'website' | 'tiktok' | 'instagram' | 'other'

export interface Ingredient {
  name: string
  /** free text, e.g. "2 כוסות", "200 גרם", "קורט" */
  amount?: string
}

export interface Recipe {
  id: string
  user_id: string
  title: string
  source_type: SourceType
  source_url: string | null
  /** path inside the "recipe-images" bucket: `${user_id}/${uuid}.jpg` */
  image_path: string | null
  description: string | null
  ingredients: Ingredient[]
  steps: string[]
  servings: number | null
  prep_minutes: number | null
  cook_minutes: number | null
  /** @deprecated older app versions kept one category here; it was copied into `categories`. Not written any more. */
  category?: string | null
  /** e.g. ["חלבי", "עיקריות"]: suggested from the ingredients (see categorize.ts), the user can change them */
  categories: string[]
  /** ids of my folders (table recipe_folders) this recipe is in */
  folder_ids: string[]
  tags: string[]
  notes: string | null
  is_favorite: boolean
  /** id of the original recipe when saved from a share link */
  shared_from: string | null
  /** first name of whoever shared it (credit), when they had set one */
  shared_by_name?: string | null
  created_at: string
  updated_at: string
}

/** Fields the user can set; the rest are filled by the database. */
export type RecipeInput = Omit<Recipe, 'id' | 'user_id' | 'created_at' | 'updated_at'>

export interface ShoppingItem {
  id: string
  /** the list it is on (table shopping_lists) */
  list_id: string
  /** the owner of that list (kept in step by a trigger) */
  user_id: string
  /** who added it (null for rows from before names existed) */
  added_by?: string | null
  text: string
  recipe_id: string | null
  checked: boolean
  created_at: string
}

/** A shopping list I can use (from my_shopping_lists()): one of mine, or one I joined. */
export interface ShoppingList {
  id: string
  name: string
  /** every user has one default list ("הרשימה שלי"); it cannot be renamed or deleted */
  is_default: boolean
  is_owner: boolean
  owner_id: string
  /** the owner's display name, when they set one */
  owner_name: string | null
  /** how many people joined it */
  member_count: number
  /** items not yet checked */
  open_count: number
}

/** A link to one of my shopping lists (table shopping_shares). */
export interface ShoppingShare {
  token: string
  owner_id: string
  list_id: string
  created_at: string
  revoked_at: string | null
}

/** What shared_shopping_list(token) returns: the list behind a link, for the join-or-copy screen. */
export interface SharedShoppingList {
  list_id: string
  name: string
  is_default: boolean
  owner_name: string | null
  is_owner: boolean
  is_member: boolean
  items: { text: string; checked: boolean }[]
}

/** Route state for /shopping: a message to show once the list opens, and which list to open. */
export interface ShoppingRouteState {
  notice?: string
  listId?: string
}

export interface RecipeShare {
  token: string
  recipe_id: string
  owner_id: string
  created_at: string
  revoked_at: string | null
}

/** What the import-recipe function returns: a draft the user reviews before saving. */
export interface RecipeDraft extends Partial<RecipeInput> {
  title: string
  source_type: SourceType
  source_url: string
  /** the function already copied the image into the user's storage folder (remote CDN links expire) */
  image_path?: string | null
  /**
   * How the ingredients/steps were found: structured = the site's recipe data (JSON-LD),
   * rules = parsed out of a caption or pasted text, none = no recipe found (only link, title, image).
   * Absent on drafts that were not imported (manual, shared).
   */
  parsed_by?: 'structured' | 'rules' | 'none'
}

/** Route state for /new: AddFromLink and SharedRecipe navigate there with a draft to review. */
export interface NewRecipeRouteState {
  draft?: RecipeDraft
  /** Shown above the form instead of the usual "check before saving" hint (Hebrew). */
  notice?: string
}

/** Read-only view of a shared recipe, returned by the share function. */
export interface SharedRecipeView {
  token: string
  recipe: Pick<
    Recipe,
    'title' | 'source_type' | 'source_url' | 'description' | 'ingredients' | 'steps' | 'servings' | 'prep_minutes' | 'cook_minutes' | 'categories' | 'tags'
  >
  /** short-lived signed URL, or null */
  image_url: string | null
  /** the sharer's first name, if they set one */
  shared_by?: string | null
}

/** Kashrut-style categories first: the app suggests them from the ingredients. */
export const CATEGORIES = ['חלבי', 'בשרי', 'פרווה', 'טבעוני', 'ארוחת בוקר', 'עיקריות', 'תוספות', 'סלטים', 'מרקים', 'מאפים', 'קינוחים', 'משקאות'] as const

export const CATEGORY_EMOJI: Record<string, string> = { חלבי: '🧀', בשרי: '🥩', פרווה: '🥕', טבעוני: '🌱' }

/** A folder the user made (table recipe_folders), shown in the Home category row. */
export interface RecipeFolder {
  id: string
  owner_id: string
  name: string
  emoji: string
  created_at: string
}

export const emptyRecipe = (): RecipeInput => ({
  title: '',
  source_type: 'manual',
  source_url: null,
  image_path: null,
  description: null,
  ingredients: [],
  steps: [],
  servings: null,
  prep_minutes: null,
  cook_minutes: null,
  categories: [],
  folder_ids: [],
  tags: [],
  notes: null,
  is_favorite: false,
  shared_from: null,
})
