import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from '../supabase'
import type { RecipeDraft } from '../types'

// Track A owns this file.

const MESSAGES: Record<string, string> = {
  invalid_url: 'הקישור לא תקין. בדקו שהעתקתם אותו במלואו.',
  blocked_url: 'אי אפשר לייבא מהכתובת הזאת.',
  not_found: 'הדף לא נמצא. אולי הקישור כבר לא פעיל?',
  timeout: 'האתר לא ענה בזמן. נסו שוב בעוד רגע.',
  too_large: 'הדף גדול מדי לייבוא.',
  too_many_redirects: 'הקישור מפנה יותר מדי פעמים.',
  fetch_failed: 'לא הצלחנו לקרוא את הדף. אפשר לנסות שוב או להוסיף ידנית.',
  unauthorized: 'פג תוקף החיבור. רעננו את האפליקציה ונסו שוב.',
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

/** A draft that keeps only the link, titled after the site ("מתכון מהאתר allrecipes.com"). */
export function linkOnlyDraft(url: string): RecipeDraft {
  const host = new URL(url).hostname.replace(/^(www|m)\./, '')
  const source_type = /(^|\.)tiktok\.com$/.test(host) ? 'tiktok' : /(^|\.)instagram\.com$/.test(host) ? 'instagram' : 'website'
  // No hyphen after "מ": "מ-host" renders scrambled in RTL ("host-מ").
  return { title: `מתכון מהאתר ${host}`, source_type, source_url: url }
}

/** Calls the import-recipe Edge Function and returns a draft to review. */
export async function importFromUrl(url: string): Promise<RecipeDraft> {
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
