// import-recipe: { url } → RecipeDraft (see recipe-app/src/lib/types.ts).
// JWT required. Fetches the page with an SSRF guard, parses it, and copies the image into the
// caller's storage folder with a client built from the caller's own token, so RLS applies.
// It never uses the service role.

import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { checkUrl, isBlockedIp, isInstagram, isTikTok, isTikTokShort } from './ssrf.ts'
import { parseRecipeHtml, parseTikTokOEmbed, fallbackTitle, type ParsedDraft } from './parse.ts'

const MAX_REDIRECTS = 3
const TIMEOUT_MS = 8000
const MAX_BYTES = 3 * 1024 * 1024
const BUCKET = 'recipe-images'
const IMAGE_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
const UA = 'Mozilla/5.0 (compatible; RecipeImporter/1.0; +https://kfirn1.github.io/recipe-app/)'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

class ImportError extends Error {
  constructor(public code: string, public status = 400) {
    super(code)
  }
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)

  try {
    const auth = req.headers.get('Authorization') ?? ''
    if (!/^Bearer\s+\S+$/i.test(auth)) throw new ImportError('unauthorized', 401)
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? publishableKey()
    const supabase = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: auth } },
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const { data: userData, error: userError } = await supabase.auth.getUser(auth.replace(/^Bearer\s+/i, ''))
    if (userError || !userData.user) throw new ImportError('unauthorized', 401)
    const uid = userData.user.id

    let body: { url?: unknown }
    try {
      body = await req.json()
    } catch {
      throw new ImportError('invalid_url')
    }
    if (typeof body.url !== 'string' || !body.url.trim()) throw new ImportError('invalid_url')
    const checked = checkUrl(body.url)
    if (!checked.ok) throw new ImportError(checked.reason === 'invalid_url' ? 'invalid_url' : 'blocked_url')

    const draft = await buildDraft(checked.url)
    const { image_url, ...rest } = draft
    const image_path = image_url ? await copyImage(supabase, uid, image_url).catch(() => null) : null
    return json({ ...rest, image_path })
  } catch (e) {
    if (e instanceof ImportError) return json({ error: e.code }, e.status)
    console.error('import-recipe failed', e)
    return json({ error: 'fetch_failed' }, 502)
  }
})

/** New-style keys: Supabase injects SUPABASE_PUBLISHABLE_KEYS as JSON ({ default: "sb_publishable_…" }). */
function publishableKey(): string {
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') ?? '{}')
    return keys.default ?? Object.values(keys)[0] ?? ''
  } catch {
    return ''
  }
}

async function buildDraft(url: URL): Promise<ParsedDraft> {
  if (isTikTok(url)) return await tiktokDraft(url)
  if (isInstagram(url)) return await instagramDraft(url)
  const res = await safeFetch(url, 'text/html,application/xhtml+xml')
  if (!res.ok) throw new ImportError(res.status === 404 ? 'not_found' : 'fetch_failed', 502)
  const html = await readText(res)
  return parseRecipeHtml(html, res.url || url.href, 'website')
}

/** Official oEmbed only. Short links (vm./vt.tiktok.com) are resolved to the full video URL first. */
async function tiktokDraft(url: URL): Promise<ParsedDraft> {
  let videoUrl = url
  if (isTikTokShort(url)) {
    try {
      const res = await safeFetch(url, 'text/html')
      await res.body?.cancel()
      const finalUrl = checkUrl(res.url)
      if (finalUrl.ok && isTikTok(finalUrl.url)) {
        videoUrl = finalUrl.url
        videoUrl.search = '' // drop tracking params
      }
    } catch {
      // oEmbed often accepts the short link as is
    }
  }
  const oembed = new URL('https://www.tiktok.com/oembed')
  oembed.searchParams.set('url', videoUrl.href)
  try {
    const res = await safeFetch(oembed, 'application/json')
    if (!res.ok) throw new Error(`oembed ${res.status}`)
    const data = JSON.parse(await readText(res))
    return parseTikTokOEmbed(data, url.href)
  } catch (e) {
    if (e instanceof ImportError && e.code === 'timeout') throw e
    return { title: 'מתכון מטיקטוק', source_type: 'tiktok', source_url: url.href, parsed_by: 'none' }
  }
}

/** Link only: try the public og: tags once and give up quietly (no scraping workarounds). */
async function instagramDraft(url: URL): Promise<ParsedDraft> {
  const fallback: ParsedDraft = { title: 'מתכון מאינסטגרם', source_type: 'instagram', source_url: url.href, parsed_by: 'none' }
  try {
    const res = await safeFetch(url, 'text/html')
    if (!res.ok) return fallback
    const draft = parseRecipeHtml(await readText(res), url.href, 'instagram')
    draft.source_url = url.href
    if (draft.title === fallbackTitle(url.href) || /^instagram$/i.test(draft.title)) draft.title = fallback.title
    return draft
  } catch {
    return fallback
  }
}

/**
 * fetch with: http(s) only, IP-literal/localhost blocking, a best-effort DNS check, manual redirects
 * (at most 3, each hop re-checked) and an 8s overall deadline. Read the body with readText/readBytes,
 * which enforce the 3MB cap.
 */
async function safeFetch(start: URL, accept: string): Promise<Response> {
  const signal = AbortSignal.timeout(TIMEOUT_MS)
  let url = start
  try {
    for (let hop = 0; ; hop++) {
      const checked = checkUrl(url)
      if (!checked.ok) throw new ImportError('blocked_url')
      await assertPublicDns(url.hostname)
      const res = await fetch(url, {
        redirect: 'manual',
        signal,
        headers: { 'User-Agent': UA, Accept: accept, 'Accept-Language': 'he,en;q=0.8' },
      })
      if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
        await res.body?.cancel()
        if (hop >= MAX_REDIRECTS) throw new ImportError('too_many_redirects', 502)
        url = new URL(res.headers.get('location')!, url)
        continue
      }
      const len = Number(res.headers.get('content-length') ?? 0)
      if (len > MAX_BYTES) {
        await res.body?.cancel()
        throw new ImportError('too_large', 413)
      }
      // Response.url is empty for manually followed redirects; expose the final URL.
      Object.defineProperty(res, 'url', { value: url.href })
      return res
    }
  } catch (e) {
    if (e instanceof ImportError) throw e
    if (e instanceof DOMException && (e.name === 'TimeoutError' || e.name === 'AbortError')) throw new ImportError('timeout', 504)
    throw new ImportError('fetch_failed', 502)
  }
}

/** Rejects hostnames that resolve to private addresses. Skipped where the runtime cannot resolve DNS. */
async function assertPublicDns(hostname: string) {
  if (hostname.startsWith('[') || /^\d+\.\d+\.\d+\.\d+$/.test(hostname)) return // literal, already checked
  const addrs: string[] = []
  for (const type of ['A', 'AAAA'] as const) {
    try {
      addrs.push(...(await Deno.resolveDns(hostname, type)))
    } catch {
      /* no record of this type, or resolveDns unavailable */
    }
  }
  if (addrs.some(isBlockedIp)) throw new ImportError('blocked_url')
}

async function readBytes(res: Response): Promise<Uint8Array> {
  if (!res.body) return new Uint8Array()
  const reader = res.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > MAX_BYTES) {
      await reader.cancel()
      throw new ImportError('too_large', 413)
    }
    chunks.push(value)
  }
  const out = new Uint8Array(total)
  let off = 0
  for (const c of chunks) {
    out.set(c, off)
    off += c.byteLength
  }
  return out
}

async function readText(res: Response): Promise<string> {
  const bytes = await readBytes(res)
  const charset = res.headers.get('content-type')?.match(/charset=([\w-]+)/i)?.[1] ?? 'utf-8'
  try {
    return new TextDecoder(charset).decode(bytes)
  } catch {
    return new TextDecoder().decode(bytes)
  }
}

/** Downloads the remote image and stores it as `${uid}/${uuid}.<ext>` with the caller's own token. */
async function copyImage(supabase: SupabaseClient, uid: string, imageUrl: string): Promise<string | null> {
  const checked = checkUrl(imageUrl)
  if (!checked.ok) return null
  const res = await safeFetch(checked.url, 'image/webp,image/jpeg,image/png;q=0.9')
  if (!res.ok) return null
  const type = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()
  const ext = IMAGE_TYPES[type]
  if (!ext) {
    await res.body?.cancel()
    return null
  }
  const bytes = await readBytes(res)
  if (!bytes.byteLength) return null
  const path = `${uid}/${crypto.randomUUID()}.${ext}`
  const { error } = await supabase.storage.from(BUCKET).upload(path, bytes, { contentType: type, upsert: false })
  if (error) {
    console.error('image upload failed', error.message)
    return null
  }
  return path
}
