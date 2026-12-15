import { supabase, unwrap } from '../supabase'
import type { Ingredient, SharedShoppingList, ShoppingItem, ShoppingListContext, ShoppingShare } from '../types'

// Every user has one list: the shopping_items rows with their user_id. They can share it by
// link; whoever joins (shopping_members) sees and edits the owner's rows instead of their own.
// RLS lets owners and members in (migration 20261215160000_shared_shopping_list.sql).

async function myId(): Promise<string> {
  const { data } = await supabase.auth.getSession()
  const id = data.session?.user.id
  if (!id) throw new Error('not signed in')
  return id
}

/** The user_id of the list I use now: the owner of the shared list I joined, or me. */
async function activeOwner(me: string): Promise<string> {
  const row = unwrap(
    await supabase.from('shopping_members').select('owner_id').eq('member_id', me).maybeSingle(),
  ) as { owner_id: string } | null
  return row?.owner_id ?? me
}

/** Which list the Shopping page shows, and how many people joined my own list. */
export async function listContext(): Promise<ShoppingListContext> {
  const me = await myId()
  const [ownerId, members] = await Promise.all([
    activeOwner(me),
    supabase.from('shopping_members').select('member_id', { count: 'exact', head: true }).eq('owner_id', me),
  ])
  if (members.error) throw new Error(members.error.message)
  return { me, ownerId, isMember: ownerId !== me, memberCount: members.count ?? 0 }
}

/** My own rows only (backup / export), even while I use a shared list. */
export async function listItems(): Promise<ShoppingItem[]> {
  const me = await myId()
  return unwrap(await supabase.from('shopping_items').select('*').eq('user_id', me).order('created_at'))
}

/**
 * Adds to the list I use now (a shared list I joined, or my own).
 * Used by RecipeView, cook mode and the Shopping page.
 */
export async function addItems(texts: string[], recipeId: string | null = null): Promise<ShoppingItem[]> {
  const cleaned = texts.map((text) => text.trim()).filter(Boolean)
  if (cleaned.length === 0) return []
  const owner = await activeOwner(await myId())
  const rows = cleaned.map((text) => ({ text, recipe_id: recipeId, user_id: owner }))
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

/** Ticks or unticks several rows at once (one merged line on the Shopping page). */
export async function setCheckedMany(ids: string[], checked: boolean): Promise<void> {
  if (ids.length === 0) return
  unwrap(await supabase.from('shopping_items').update({ checked }).in('id', ids))
}

export async function deleteItems(ids: string[]): Promise<void> {
  if (ids.length === 0) return
  unwrap(await supabase.from('shopping_items').delete().in('id', ids))
}

/** Deletes the checked items of one list (RLS would also allow the other list I can see). */
export async function clearChecked(ownerId: string): Promise<void> {
  unwrap(await supabase.from('shopping_items').delete().eq('user_id', ownerId).eq('checked', true))
}

/** A shopping item plus the title of the recipe it came from (null for manual items or a deleted recipe). */
export type ShoppingItemWithRecipe = ShoppingItem & { recipe_title: string | null }

/**
 * The Shopping page list: items with their recipe title, through the recipe_id foreign key.
 * On a shared list, an item someone else added from their own recipe comes back without the
 * recipe (RLS hides other people's recipes), so it shows under "כללי" instead of a dead link.
 */
export async function listItemsWithRecipe(ownerId: string): Promise<ShoppingItemWithRecipe[]> {
  const rows = unwrap(
    await supabase.from('shopping_items').select('*, recipes(title)').eq('user_id', ownerId).order('created_at'),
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
export function subscribeToList(ownerId: string, onChange: (deletedId?: string) => void): () => void {
  const filter = `user_id=eq.${ownerId}`
  const channel = supabase
    .channel(`shopping-${ownerId}-${crypto.randomUUID()}`)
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

// ───────────── sharing my list ─────────────

export async function getActiveListShare(): Promise<ShoppingShare | null> {
  const me = await myId()
  const rows = unwrap(
    await supabase
      .from('shopping_shares')
      .select('*')
      .eq('owner_id', me)
      .is('revoked_at', null)
      .order('created_at', { ascending: false })
      .limit(1),
  ) as ShoppingShare[]
  return rows[0] ?? null
}

/** Creates (or returns the active) link to my list. */
export async function createListShare(): Promise<ShoppingShare> {
  const active = await getActiveListShare()
  if (active) return active
  return unwrap(await supabase.from('shopping_shares').insert({}).select().single()) as ShoppingShare
}

/** Stops sharing my list: the link stops working and everyone who joined goes back to their own list. */
export async function stopSharingList(): Promise<void> {
  const me = await myId()
  unwrap(
    await supabase
      .from('shopping_shares')
      .update({ revoked_at: new Date().toISOString() })
      .eq('owner_id', me)
      .is('revoked_at', null),
  )
  unwrap(await supabase.from('shopping_members').delete().eq('owner_id', me))
}

/** Leaves the shared list I joined; the app goes back to my own list. */
export async function leaveSharedList(): Promise<void> {
  const me = await myId()
  unwrap(await supabase.from('shopping_members').delete().eq('member_id', me))
}

/** Deletes my shares and memberships (both directions). Used by "delete everything". */
export async function deleteSharing(): Promise<void> {
  const me = await myId()
  unwrap(await supabase.from('shopping_members').delete().or(`member_id.eq.${me},owner_id.eq.${me}`))
  unwrap(await supabase.from('shopping_shares').delete().eq('owner_id', me))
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

/** Household: from now on this phone shows and fills the owner's list. */
export async function joinSharedList(token: string): Promise<void> {
  const { error } = await supabase.rpc('join_shopping_list', { share_token: token })
  if (error) throw rpcError(error)
}

/** Personal copy: adds the open items to the list I use now. Returns how many were added. */
export async function copySharedList(token: string): Promise<number> {
  const { data, error } = await supabase.rpc('copy_shared_shopping_list', { share_token: token })
  if (error) throw rpcError(error)
  return (data as number | null) ?? 0
}
