import { supabase, unwrap } from '../supabase'

// The user's optional first name (table profiles). Shown to people they share a shopping list
// with, and as credit on recipes they share. Cached in localStorage so screens show it at once.

const CACHE_KEY = 'my-name'

export const MAX_NAME = 40

export function cachedName(): string {
  try {
    return localStorage.getItem(CACHE_KEY) ?? ''
  } catch {
    return ''
  }
}

function cache(name: string) {
  try {
    if (name) localStorage.setItem(CACHE_KEY, name)
    else localStorage.removeItem(CACHE_KEY)
  } catch {
    /* private mode */
  }
}

export async function getMyName(): Promise<string> {
  const { data } = await supabase.auth.getSession()
  const me = data.session?.user.id
  if (!me) return cachedName()
  const row = unwrap(
    await supabase.from('profiles').select('display_name').eq('user_id', me).maybeSingle(),
  ) as { display_name: string } | null
  const name = row?.display_name ?? ''
  cache(name)
  return name
}

/** Saves (or, with an empty string, removes) my name. */
export async function setMyName(raw: string): Promise<string> {
  const name = raw.trim().replace(/\s+/g, ' ').slice(0, MAX_NAME)
  const { data } = await supabase.auth.getSession()
  const me = data.session?.user.id
  if (!me) throw new Error('not signed in')
  if (name) unwrap(await supabase.from('profiles').upsert({ user_id: me, display_name: name }))
  else unwrap(await supabase.from('profiles').delete().eq('user_id', me))
  cache(name)
  return name
}

/** user_id → name for the people on a shopping list I own or joined. */
export async function listPeople(ownerId: string): Promise<Map<string, string>> {
  const { data, error } = await supabase.rpc('shopping_list_people', { list_owner: ownerId })
  if (error) throw new Error(error.message)
  return new Map(((data ?? []) as { user_id: string; display_name: string }[]).map((p) => [p.user_id, p.display_name]))
}
