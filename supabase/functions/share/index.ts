// share: read and copy recipes that another user shared by link.
// JWT required (any signed-in user, anonymous included).
//   GET  ?token=…      → SharedRecipeView (1-hour signed image URL, sharer's first name if set). 404 if unknown or revoked.
//   POST { token }     → { id } of a copy in the caller's own book (image copied too).
// It uses the service role (SUPABASE_SERVICE_ROLE_KEY, injected by Supabase) because the recipe
// belongs to someone else. It only ever returns the whitelisted recipe fields below, never
// user_id / owner_id, notes or anything else of the owner's.

import { createClient } from 'npm:@supabase/supabase-js@2'

const BUCKET = 'recipe-images'
const TOKEN_RE = /^[A-Za-z0-9_-]{16,64}$/
const PUBLIC_FIELDS = [
  'title', 'source_type', 'source_url', 'description', 'ingredients', 'steps',
  'servings', 'prep_minutes', 'cook_minutes', 'categories', 'tags',
] as const
const MIME_BY_EXT: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

function serviceKey(): string {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (legacy) return legacy
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}')
    return keys.default ?? Object.values(keys)[0] ?? ''
  } catch {
    return ''
  }
}

/** `<owner uid>/<one file name>`: no sub-folders, no `..`, nothing outside the owner's folder. */
function isOwnImagePath(path: string, ownerId: string): boolean {
  const prefix = `${ownerId}/`
  if (!path.startsWith(prefix)) return false
  const name = path.slice(prefix.length)
  return /^[A-Za-z0-9._-]+$/.test(name) && !name.includes('..')
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'GET' && req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, serviceKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  try {
    const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim()
    if (!jwt) return json({ error: 'unauthorized' }, 401)
    const { data: userData, error: userError } = await admin.auth.getUser(jwt)
    if (userError || !userData.user) return json({ error: 'unauthorized' }, 401)
    const callerId = userData.user.id

    let token: unknown
    if (req.method === 'GET') {
      token = new URL(req.url).searchParams.get('token')
    } else {
      try {
        token = (await req.json())?.token
      } catch {
        token = null
      }
    }
    if (typeof token !== 'string' || !TOKEN_RE.test(token)) return json({ error: 'not_found' }, 404)

    const { data: share, error: shareError } = await admin
      .from('recipe_shares')
      .select('token, recipe_id, revoked_at')
      .eq('token', token)
      .maybeSingle()
    if (shareError) throw shareError
    if (!share || share.revoked_at) return json({ error: 'not_found' }, 404)

    const { data: recipe, error: recipeError } = await admin
      .from('recipes')
      .select(['id', 'user_id', 'image_path', ...PUBLIC_FIELDS].join(','))
      .eq('id', share.recipe_id)
      .maybeSingle()
    if (recipeError) throw recipeError
    if (!recipe) return json({ error: 'not_found' }, 404)
    const r = recipe as unknown as Record<string, unknown> & { id: string; user_id: string; image_path: string | null }
    // image_path is a column the owner can edit. The service role can read every user's files,
    // so only ever touch a path inside the owner's own folder.
    if (r.image_path && !isOwnImagePath(r.image_path, r.user_id)) r.image_path = null

    const publicRecipe = Object.fromEntries(PUBLIC_FIELDS.map((k) => [k, r[k] ?? null]))
    publicRecipe.ingredients ??= []
    publicRecipe.steps ??= []
    publicRecipe.tags ??= []
    publicRecipe.categories ??= []

    // The sharer's chosen first name (profiles), for the credit line. Null if they never set one.
    const { data: profile } = await admin.from('profiles').select('display_name').eq('user_id', r.user_id).maybeSingle()
    const sharedBy = (profile?.display_name as string | undefined)?.trim().slice(0, 40) || null

    if (req.method === 'GET') {
      let image_url: string | null = null
      if (r.image_path) {
        const { data } = await admin.storage.from(BUCKET).createSignedUrl(r.image_path, 3600)
        image_url = data?.signedUrl ?? null
      }
      return json({ token, recipe: publicRecipe, image_url, shared_by: sharedBy })
    }

    // POST: copy into the caller's book.
    if (r.user_id === callerId) return json({ id: r.id }) // my own recipe: nothing to copy

    // Saving twice (double tap, reopened link) returns the earlier copy.
    const { data: existing } = await admin
      .from('recipes')
      .select('id')
      .eq('user_id', callerId)
      .eq('shared_from', r.id)
      .limit(1)
      .maybeSingle()
    if (existing) return json({ id: existing.id })

    let image_path: string | null = null
    if (r.image_path) {
      const { data: blob } = await admin.storage.from(BUCKET).download(r.image_path)
      if (blob) {
        const ext = (r.image_path.split('.').pop() ?? 'jpg').toLowerCase()
        const contentType = MIME_BY_EXT[ext] ?? blob.type ?? 'image/jpeg'
        const path = `${callerId}/${crypto.randomUUID()}.${MIME_BY_EXT[ext] ? ext : 'jpg'}`
        const { error } = await admin.storage.from(BUCKET).upload(path, blob, { contentType, upsert: false })
        if (!error) image_path = path
        else console.error('share image copy failed', error.message)
      }
    }

    // Service role bypasses RLS, so user_id must be set explicitly to the caller.
    const { data: inserted, error: insertError } = await admin
      .from('recipes')
      .insert({ ...publicRecipe, user_id: callerId, image_path, shared_from: r.id, shared_by_name: sharedBy, is_favorite: false, notes: null })
      .select('id')
      .single()
    if (insertError) {
      if (image_path) await admin.storage.from(BUCKET).remove([image_path])
      throw insertError
    }
    return json({ id: inserted.id })
  } catch (e) {
    console.error('share failed', e)
    return json({ error: 'server_error' }, 500)
  }
})
