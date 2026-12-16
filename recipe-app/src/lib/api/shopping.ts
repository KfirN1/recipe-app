import { supabase, unwrap } from '../supabase'
import type { Ingredient, SharedShoppingList, ShoppingItem, ShoppingList, ShoppingShare } from '../types'

// A user can use several lists at once: their default list ("הרשימה שלי"), lists they opened,
// and lists others shared with them (shopping_list_members). Each list has its own invite link.
// RLS lets owners and members in (migration 20261217000000_shopping_lists.sql).

export async function myId(): Promise<string> {
  const { data } = await supabase.auth.getSession()
  const id = data.session?.user.id
  if (!id) throw new Error('not signed in')
  return id
}

export const MAX_LIST_NAME = 40

/** The name a list shows on its tab. */
export function listTitle(l: Pick<ShoppingList, 'name' | 'is_default' | 'is_owner' | 'owner_name'>): string {
  if (!l.is_default) return l.name
  if (l.is_owner) return 'הרשימה שלי'
  return l.owner_name ? `הרשימה של ${l.owner_name}` : 'רשימה משותפת'
}

/** Every list I can use: my default list first, then lists I opened, then lists I joined. */
export async function myLists(): Promise<ShoppingList[]> {
  const { data, error } = await supabase.rpc('my_shopping_lists')
  if (error) throw new Error(error.message)
  return (data ?? []) as ShoppingList[]
}

export async function createList(name: string): Promise<ShoppingList> {
  const clean = name.trim().replace(/\s+/g, ' ').slice(0, MAX_LIST_NAME)
  const row = unwrap(
    await supabase.from('shopping_lists').insert({ name: clean }).select().single(),
  ) as Omit<ShoppingList, 'is_owner' | 'owner_name' | 'member_count' | 'open_count'>
  return { ...row, is_owner: true, owner_name: null, member_count: 0, open_count: 0 }
}

export async function renameList(id: string, name: string): Promise<void> {
  const clean = name.trim().replace(/\s+/g, ' ').slice(0, MAX_LIST_NAME)
  unwrap(await supabase.from('shopping_lists').update({ name: clean }).eq('id', id))
}

/** Deletes one of my lists (not the default one) with its items, link and members. */
export async function deleteList(id: string): Promise<void> {
  unwrap(await supabase.from('shopping_lists').delete().eq('id', id))
}

// ── the list I use now: the tab opened last, also where "הוסף לרשימת הקניות" goes ──

const ACTIVE_KEY = 'shopping-list'

export function activeList(): { id: string; title: string } | null {
  try {
    const v = JSON.parse(localStorage.getItem(ACTIVE_KEY) ?? 'null') as { id?: unknown; title?: unknown } | null
    return v && typeof v.id === 'string' ? { id: v.id, title: typeof v.title === 'string' ? v.title : '' } : null
  } catch {
    return null
  }
}

export function rememberActiveList(id: string | null, title = ''): void {
  try {
    if (id) localStorage.setItem(ACTIVE_KEY, JSON.stringify({ id, title }))
    else localStorage.removeItem(ACTIVE_KEY)
  } catch {
    /* private mode */
  }
}

/** My own rows only (backup / export): the items on the lists I own. */
export async function listItems(): Promise<ShoppingItem[]> {
  const me = await myId()
  return unwrap(await supabase.from('shopping_items').select('*').eq('user_id', me).order('created_at'))
}

/**
 * Adds items to a list: the one given, else the list I use now, else my default list.
 * Used by RecipeView, cook mode and the Shopping page.
 */
export async function addItems(
  texts: string[],
  recipeId: string | null = null,
  listId?: string,
): Promise<ShoppingItem[]> {
  const cleaned = texts.map((text) => text.trim()).filter(Boolean)
  if (cleaned.length === 0) return []
  const target = listId ?? activeList()?.id
  const rows = (list: string | undefined) =>
    cleaned.map((text) => ({ text, recipe_id: recipeId, ...(list ? { list_id: list } : {}) }))
  const { data, error } = await supabase.from('shopping_items').insert(rows(target)).select()
  if (!error) return data as ShoppingItem[]
  // The remembered list is gone (deleted, or I was removed): fall back to my default list.
  if (target && !listId) {
    rememberActiveList(null)
    return unwrap(await supabase.from('shopping_items').insert(rows(undefined)).select())
  }
  throw new Error(error.message)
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

/** Ticks or unticks several rows at once (one merged line on the Shopping page). */
export async function setCheckedMany(ids: string[], checked: boolean): Promise<void> {
  if (ids.length === 0) return
  unwrap(await supabase.from('shopping_items').update({ checked }).in('id', ids))
}

export async function deleteItems(ids: string[]): Promise<void> {
  if (ids.length === 0) return
  unwrap(await supabase.from('shopping_items').delete().in('id', ids))
}

/** A shopping item plus the title of the recipe it came from (null for manual items or a deleted recipe). */
export type ShoppingItemWithRecipe = ShoppingItem & { recipe_title: string | null }

/**
 * One list's items with their recipe title, through the recipe_id foreign key.
 * On a shared list, an item someone else added from their own recipe comes back without the
 * recipe (RLS hides other people's recipes), so it shows under "כללי" instead of a dead link.
 */
export async function listItemsWithRecipe(listId: string): Promise<ShoppingItemWithRecipe[]> {
  const rows = unwrap(
    await supabase.from('shopping_items').select('*, recipes(title)').eq('list_id', listId).order('created_at'),
  ) as unknown as (ShoppingItem & { recipes: { title: string } | null })[]
  return rows.map(({ recipes, ...item }) => ({
    ...item,
    recipe_id: recipes ? item.recipe_id : null,
    recipe_title: recipes?.title ?? null,
  }))
}

/**
 * Calls onChange whenever someone adds, ticks or removes an item on this list.
 * Inserts and updates are filtered by list (and checked against RLS by Realtime). Deletes
 * cannot be filtered and carry only the row id, so the caller decides if the id is theirs.
 * Returns the unsubscribe function.
 */
export function subscribeToList(listId: string, onChange: (deletedId?: string) => void): () => void {
  const filter = `list_id=eq.${listId}`
  const channel = supabase
    .channel(`shopping-${listId}-${crypto.randomUUID()}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'shopping_items', filter }, () => onChange())
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'shopping_items', filter }, () => onChange())
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'shopping_items' }, (p) =>
      onChange((p.old as { id?: string }).id ?? ''),
    )
    .subscribe()
  return () => {
    void supabase.removeChannel(channel)
  }
}

// ───────────── sharing one of my lists ─────────────

export async function getActiveListShare(listId: string): Promise<ShoppingShare | null> {
  const rows = unwrap(
    await supabase
      .from('shopping_shares')
      .select('*')
      .eq('list_id', listId)
      .is('revoked_at', null)
      .order('created_at', { ascending: false })
      .limit(1),
  ) as ShoppingShare[]
  return rows[0] ?? null
}

/** Creates (or returns the active) link to one of my lists. */
export async function createListShare(listId: string): Promise<ShoppingShare> {
  const active = await getActiveListShare(listId)
  if (active) return active
  return unwrap(await supabase.from('shopping_shares').insert({ list_id: listId }).select().single()) as ShoppingShare
}

/** Stops sharing a list: its link stops working and everyone who joined loses it. */
export async function stopSharingList(listId: string): Promise<void> {
  unwrap(
    await supabase
      .from('shopping_shares')
      .update({ revoked_at: new Date().toISOString() })
      .eq('list_id', listId)
      .is('revoked_at', null),
  )
  unwrap(await supabase.from('shopping_list_members').delete().eq('list_id', listId))
}

/** Leaves a list someone shared with me; it stays with them. */
export async function leaveSharedList(listId: string): Promise<void> {
  const me = await myId()
  unwrap(await supabase.from('shopping_list_members').delete().eq('list_id', listId).eq('member_id', me))
}

/** Deletes my shares and memberships (both directions). Used by "delete everything". */
export async function deleteSharing(): Promise<void> {
  const me = await myId()
  // RLS limits this to rows I may delete: my memberships and the members of my lists.
  unwrap(await supabase.from('shopping_list_members').delete().not('list_id', 'is', null))
  unwrap(await supabase.from('shopping_shares').delete().eq('owner_id', me))
  // My extra lists go too (the default list stays, empty).
  unwrap(await supabase.from('shopping_lists').delete().eq('owner_id', me).eq('is_default', false))
}

export const listShareLink = (token: string) => `${location.origin}${import.meta.env.BASE_URL}#/l/${token}`

// ───────────── opening someone else's link ─────────────

/** Thrown when the link is unknown or the owner stopped sharing. */
export class ListShareNotFoundError extends Error {
  constructor() {
    super('הקישור לא קיים או שהשיתוף הופסק.')
  }
}

function rpcError(error: { message: string; code?: string }): Error {
  if (error.code === 'P0002' || error.message.includes('share_not_found')) return new ListShareNotFoundError()
  return new Error('משהו השתבש. בדקו את החיבור ונסו שוב.')
}

export async function getSharedList(token: string): Promise<SharedShoppingList> {
  const { data, error } = await supabase.rpc('shared_shopping_list', { share_token: token })
  if (error) throw rpcError(error)
  if (!data) throw new ListShareNotFoundError()
  return data as SharedShoppingList
}

/** Joins the list behind a link; it appears next to my other lists. Returns the list id. */
export async function joinSharedList(token: string): Promise<string> {
  const { data, error } = await supabase.rpc('join_shopping_list', { share_token: token })
  if (error) throw rpcError(error)
  return data as string
}

/** Personal copy: adds the open items to one of my lists (default: my default list). Returns how many were added. */
export async function copySharedList(token: string, targetListId?: string): Promise<number> {
  const { data, error } = await supabase.rpc('copy_shared_shopping_list', {
    share_token: token,
    target_list: targetListId ?? null,
  })
  if (error) throw rpcError(error)
  return (data as number | null) ?? 0
}

/** Where addItems just put the items, for the toast: "לרשימת הקניות", or the list's name. */
export function addedToLabel(): string {
  const title = activeList()?.title
  return title && title !== 'הרשימה שלי' ? `ל"${title}"` : 'לרשימת הקניות'
}
