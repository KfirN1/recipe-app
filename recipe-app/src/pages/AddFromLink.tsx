import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { extractUrl, importFromUrl, isSiteRefused, LINK_ONLY_NOTICE, linkOnlyDraft, shareTokenFromUrl } from '../lib/api/import'
import type { NewRecipeRouteState } from '../lib/types'

// Track A owns this page: #/add, and #/add?url=… (Android share_target lands here).

export default function AddFromLink() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const initial = params.get('url') ?? ''
  const [input, setInput] = useState(initial)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [canPaste] = useState(() => typeof navigator.clipboard?.readText === 'function')
  const requestId = useRef(0)
  const autoStarted = useRef<string | null>(null)

  // Ignore a result that arrives after leaving the page. (A flag, not a counter bump: StrictMode
  // unmounts and remounts once in development, and the autostarted import must still land.)
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  async function start(text: string) {
    const trimmed = text.trim()
    if (!trimmed) {
      setError('הדביקו קישור למתכון.')
      return
    }
    const token = shareTokenFromUrl(trimmed)
    if (token) {
      navigate(`/s/${token}`)
      return
    }
    const url = extractUrl(trimmed) ?? (/^[\w.-]+\.[a-z]{2,}(\/\S*)?$/i.test(trimmed) ? `https://${trimmed}` : null)
    if (!url) {
      setError('זה לא נראה כמו קישור. העתיקו את הקישור המלא, שמתחיל ב-https://')
      return
    }
    setInput(url)
    setError(null)
    setLoading(true)
    const id = ++requestId.current
    try {
      const draft = await importFromUrl(url)
      if (!mounted.current || id !== requestId.current) return
      const state: NewRecipeRouteState = { draft }
      navigate('/new', { state, replace: true })
    } catch (e) {
      if (!mounted.current || id !== requestId.current) return
      if (isSiteRefused(e)) {
        // The site blocks servers, not people: keep the link and let the user finish by hand.
        const state: NewRecipeRouteState = { draft: linkOnlyDraft(url), notice: LINK_ONLY_NOTICE }
        navigate('/new', { state, replace: true })
        return
      }
      setError((e as Error).message)
      setLoading(false)
    }
  }

  // Autostart for ?url= (once per URL, also under StrictMode's double effects).
  const autoStart = useEffectEvent((url: string) => {
    if (autoStarted.current === url) return
    autoStarted.current = url
    void start(url)
  })
  useEffect(() => {
    if (initial) autoStart(initial)
  }, [initial])

  async function paste() {
    try {
      const text = await navigator.clipboard.readText()
      if (!text.trim()) {
        setError('הלוח ריק. העתיקו קודם את הקישור.')
        return
      }
      setInput(text.trim())
      void start(text)
    } catch {
      setError('אין גישה ללוח. לחצו לחיצה ארוכה בתיבה ובחרו "הדבק".')
    }
  }

  /** "הוסף ידנית" keeps the link (and where it came from) when the import failed. */
  function manualState(): NewRecipeRouteState | undefined {
    const url = extractUrl(input)
    if (!url || !error) return undefined
    const host = new URL(url).hostname
    const source_type = /(^|\.)tiktok\.com$/.test(host) ? 'tiktok' : /(^|\.)instagram\.com$/.test(host) ? 'instagram' : 'website'
    return { draft: { title: '', source_type, source_url: url } }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!loading) void start(input)
  }

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-2xl font-bold">הוספת מתכון מקישור</h1>
        <p className="mt-1 text-stone-600">קישור מטיקטוק, מאינסטגרם או מכל אתר מתכונים. נמלא את מה שאפשר ותוכלו לערוך לפני השמירה.</p>
      </header>

      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3">
        <label htmlFor="recipe-url" className="sr-only">
          קישור למתכון
        </label>
        <input
          id="recipe-url"
          type="url"
          inputMode="url"
          dir="ltr"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          placeholder="https://…"
          value={input}
          onChange={(e) => {
            setInput(e.target.value)
            setError(null)
          }}
          disabled={loading}
          className="min-h-12 w-full rounded-xl border border-stone-300 bg-white px-4 text-start text-base focus:border-brand-500 focus:outline-none disabled:bg-stone-100"
        />
        <div className="flex gap-2">
          {canPaste && (
            <button
              type="button"
              onClick={paste}
              disabled={loading}
              className="min-h-12 flex-1 rounded-xl border border-brand-500 bg-white font-semibold text-brand-700 active:bg-brand-100 disabled:opacity-60"
            >
              📋 הדבק קישור
            </button>
          )}
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="min-h-12 flex-1 rounded-xl bg-brand-700 font-semibold text-white active:bg-brand-900 disabled:opacity-60"
          >
            ייבא מתכון
          </button>
        </div>
      </form>

      {loading && (
        <div role="status" aria-live="polite" className="flex items-center gap-3 rounded-xl bg-white p-4 shadow-sm">
          <span className="size-5 animate-spin rounded-full border-2 border-brand-100 border-t-brand-700" aria-hidden />
          <span className="text-stone-700">קורא את המתכון… זה יכול לקחת כמה שניות.</span>
        </div>
      )}

      {error && !loading && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-800">
          {error}
        </div>
      )}

      <div className="flex flex-col items-center gap-1 border-t border-stone-200 pt-5 text-center">
        <p className="text-sm text-stone-500">אין קישור? או שהייבוא לא הצליח?</p>
        <Link to="/new" state={manualState()} className="min-h-11 content-center px-4 font-semibold text-brand-700 underline">
          הוסף ידנית
        </Link>
      </div>
    </div>
  )
}
