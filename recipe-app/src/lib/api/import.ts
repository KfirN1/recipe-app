import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from '../supabase'
import type { RecipeDraft, SourceType } from '../types'
// The same rule-based parser the import-recipe Edge Function uses for captions (pure TS, no Deno).
import { parseRecipeText } from '../../../../supabase/functions/import-recipe/text.ts'

// Import: links through the import-recipe function, pasted text parsed on the phone.

const MESSAGES: Record<string, string> = {
  invalid_url: 'הקישור לא תקין. בדקו שהעתקתם אותו במלואו.',
  blocked_url: 'אי אפשר לייבא מהכתובת הזאת.',
  not_found: 'הדף לא נמצא. אולי הקישור כבר לא פעיל?',
  timeout: 'האתר לא ענה בזמן. נסו שוב בעוד רגע.',
  too_large: 'הדף גדול מדי לייבוא.',
  too_many_redirects: 'הקישור מפנה יותר מדי פעמים.',
  fetch_failed: 'לא הצלחנו לקרוא את הדף. אפשר לנסות שוב או להוסיף ידנית.',
  unauthorized: 'פג תוקף החיבור. רעננו את האפליקציה ונסו שוב.',
  no_recipe_found: 'לא מצאנו מצרכים או שלבים בטקסט. ודאו שהעתקתם את כל הכיתוב, או הוסיפו את המתכון ידנית.',
}
const NETWORK_ERROR = 'אין חיבור לשרת. בדקו את האינטרנט ונסו שוב.'

/** Thrown by importFromUrl; `message` is ready to show (Hebrew). */
export class ImportError extends Error {
  code: string
  constructor(code: string) {
    super(MESSAGES[code] ?? MESSAGES.fetch_failed)
    this.code = code
  }
}

/** First http(s) URL in a pasted text ("Check this out https://vm.tiktok.com/…"), or null. */
export function extractUrl(text: string): string | null {
  const m = text.match(/https?:\/\/[^\s<>"'״]+/i)
  return m ? m[0].replace(/[.,;:!?)\]}]+$/, '') : null
}

/** Token of one of our own share links (`…#/s/<token>`), or null. */
export function shareTokenFromUrl(text: string): string | null {
  const m = text.match(/#\/s\/([A-Za-z0-9_-]{16,64})/)
  return m ? m[1] : null
}

/** Token of one of our own shopping-list links (`…#/l/<token>`), or null. */
export function listShareTokenFromUrl(text: string): string | null {
  const m = text.match(/#\/l\/([A-Za-z0-9_-]{16,64})/)
  return m ? m[1] : null
}

/**
 * Errors where the site itself would not let our server read the page (bot protection,
 * slow or huge pages). The link is fine for a person, so we save it as a link-only recipe.
 * Not here: a dead link (not_found), a blocked/invalid address, auth or no network.
 */
const SITE_REFUSED = new Set(['fetch_failed', 'timeout', 'too_large', 'too_many_redirects'])

export function isSiteRefused(e: unknown): boolean {
  return e instanceof ImportError && SITE_REFUSED.has(e.code)
}

export const LINK_ONLY_NOTICE =
  'האתר לא איפשר לנו לקרוא את המתכון. שמרנו את הקישור, ואפשר להשלים את הפרטים או לשמור כמו שזה. הכפתור "למתכון המקורי" יפתח את האתר.'

const sourceTypeOf = (url: string | null | undefined): SourceType => {
  if (!url) return 'manual'
  try {
    const host = new URL(url).hostname
    return /(^|\.)tiktok\.com$/.test(host) ? 'tiktok' : /(^|\.)instagram\.com$/.test(host) ? 'instagram' : 'website'
  } catch {
    return 'manual'
  }
}

/**
 * Turns pasted text (a TikTok/Instagram caption, a WhatsApp message…) into a draft, right on the
 * phone: no server call. With `base` (a link import that found no recipe), the result keeps its
 * link, title and image and adds the parsed ingredients and steps.
 * Throws ImportError('no_recipe_found') when the text has neither ingredients nor steps.
 */
export function importFromText(text: string, base?: RecipeDraft): RecipeDraft {
  const t = parseRecipeText(text)
  if (!t.found) throw new ImportError('no_recipe_found')
  const parsedTitle = t.title ? (t.title.length > 80 ? `${t.title.slice(0, 79).trimEnd()}…` : t.title) : ''
  // Fallback titles from the import ("מתכון מטיקטוק", "מתכון מהאתר …") lose to a real one from the text.
  const baseTitle = base?.title && !/^מתכון (?:מ|חדש)/.test(base.title) ? base.title : ''
  return {
    ...base,
    title: baseTitle || parsedTitle || base?.title || '',
    source_type: base?.source_type ?? 'manual',
    source_url: base?.source_url ?? '',
    // The intro is often just the title line again; then it adds nothing.
    description: (t.intro && t.intro !== t.title ? t.intro : null) ?? base?.description ?? null,
    ingredients: t.ingredients,
    steps: t.steps,
    servings: t.servings ?? base?.servings ?? null,
    prep_minutes: t.prep_minutes ?? base?.prep_minutes ?? null,
    cook_minutes: t.cook_minutes ?? base?.cook_minutes ?? null,
    tags: t.tags.length ? t.tags : (base?.tags ?? []),
    parsed_by: 'rules',
  }
}

/** True when a link import came back with only a title/image: offer to paste the caption. */
export const foundNoRecipe = (d: RecipeDraft) => d.parsed_by === 'none'

/** A draft that keeps only the link, titled after the site ("מתכון מהאתר allrecipes.com"). */
export function linkOnlyDraft(url: string): RecipeDraft {
  const host = new URL(url).hostname.replace(/^(www|m)\./, '')
  const source_type = sourceTypeOf(url)
  // No hyphen after "מ": "מ-host" renders scrambled in RTL ("host-מ").
  return { title: `מתכון מהאתר ${host}`, source_type, source_url: url }
}

/** What the Python import service returns: a draft, plus free text that may contain a recipe. */
export type ServiceDraft = RecipeDraft & { caption?: string }

/** The service only reads structured recipe data; captions go through the same rules as pasted text. */
export function draftFromService({ caption, ...draft }: ServiceDraft): RecipeDraft {
  if (draft.parsed_by !== 'none' || !caption) return draft
  try {
    return importFromText(caption, draft)
  } catch {
    return draft
  }
}

async function importFromService(endpoint: string, url: string): Promise<RecipeDraft> {
  const { data } = await supabase.auth.getSession()
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (data.session) headers.Authorization = `Bearer ${data.session.access_token}`
  const res = await fetch(endpoint, { method: 'POST', headers, body: JSON.stringify({ url }) }).catch(() => {
    throw new Error(NETWORK_ERROR)
  })
  const body = await res.json().catch(() => null)
  if (!res.ok || !body?.title) throw new ImportError(typeof body?.error === 'string' ? body.error : 'fetch_failed')
  return draftFromService(body)
}

/**
 * Turns a link into a draft to review. Uses the import-recipe Edge Function, or the Python service
 * in import-service/ when the app was built with VITE_IMPORT_API_URL (the Docker setup).
 */
export async function importFromUrl(url: string): Promise<RecipeDraft> {
  const endpoint = import.meta.env.VITE_IMPORT_API_URL as string | undefined
  if (endpoint) return importFromService(endpoint, url)
  const { data, error } = await supabase.functions.invoke<RecipeDraft>('import-recipe', { body: { url } })
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const body = await (error.context as Response).json().catch(() => null)
      throw new ImportError(typeof body?.error === 'string' ? body.error : 'fetch_failed')
    }
    throw new Error(NETWORK_ERROR)
  }
  if (!data?.title) throw new ImportError('fetch_failed')
  return data
}
