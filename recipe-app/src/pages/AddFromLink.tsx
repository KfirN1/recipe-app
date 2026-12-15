import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  extractUrl,
  foundNoRecipe,
  importFromText,
  importFromUrl,
  isSiteRefused,
  LINK_ONLY_NOTICE,
  linkOnlyDraft,
  shareTokenFromUrl,
} from '../lib/api/import'
import type { NewRecipeRouteState, RecipeDraft } from '../lib/types'

// #/add, and #/add?url=… (Android share_target lands here).
// A link is imported by the import-recipe function; pasted text (a caption) is parsed on the phone.

export default function AddFromLink() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const initial = params.get('url') ?? ''
  const [input, setInput] = useState(initial)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [canPaste] = useState(() => typeof navigator.clipboard?.readText === 'function')
  /** "paste text" mode: the textarea is open */
  const [textMode, setTextMode] = useState(false)
  const [text, setText] = useState('')
  const [textError, setTextError] = useState<string | null>(null)
  /** A link import that came back without ingredients or steps: we ask for the caption text. */
  const [noRecipe, setNoRecipe] = useState<RecipeDraft | null>(null)
  const requestId = useRef(0)
  const autoStarted = useRef<string | null>(null)
  const textRef = useRef<HTMLTextAreaElement>(null)

  // Ignore a result that arrives after leaving the page. (A flag, not a counter bump: StrictMode
  // unmounts and remounts once in development, and the autostarted import must still land.)
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  useEffect(() => {
    if (textMode) textRef.current?.focus()
  }, [textMode])

  function goToReview(draft: RecipeDraft, notice?: string) {
    const state: NewRecipeRouteState = { draft, notice }
    navigate('/new', { state, replace: true })
  }

  async function start(raw: string) {
    const trimmed = raw.trim()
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
      // A whole caption pasted into the link box: parse it as text.
      if (trimmed.length > 40 && /\s/.test(trimmed)) {
        setText(trimmed)
        setInput('')
        setTextMode(true)
        submitText(trimmed)
        return
      }
      setError('זה לא נראה כמו קישור. העתיקו את הקישור המלא, שמתחיל ב-https://')
      return
    }
    setInput(url)
    setError(null)
    setNoRecipe(null)
    setLoading(true)
    const id = ++requestId.current
    try {
      const draft = await importFromUrl(url)
      if (!mounted.current || id !== requestId.current) return
      if (foundNoRecipe(draft)) {
        setNoRecipe(draft)
        setLoading(false)
        return
      }
      goToReview(draft)
    } catch (e) {
      if (!mounted.current || id !== requestId.current) return
      if (isSiteRefused(e)) {
        // The site blocks servers, not people: keep the link and let the user finish by hand.
        goToReview(linkOnlyDraft(url), LINK_ONLY_NOTICE)
        return
      }
      setError((e as Error).message)
      setLoading(false)
    }
  }

  function submitText(value = text) {
    if (!value.trim()) {
      setTextError('הדביקו את טקסט המתכון.')
      return
    }
    try {
      goToReview(importFromText(value, noRecipe ?? undefined))
    } catch (e) {
      setTextError((e as Error).message)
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
      const value = await navigator.clipboard.readText()
      if (!value.trim()) {
        setError('הלוח ריק. העתיקו קודם את הקישור.')
        return
      }
      setInput(value.trim())
      void start(value)
    } catch {
      setError('אין גישה ללוח. לחצו לחיצה ארוכה בתיבה ובחרו "הדבק".')
    }
  }

  async function pasteText() {
    try {
      const value = await navigator.clipboard.readText()
      if (!value.trim()) {
        setTextError('הלוח ריק. העתיקו קודם את הטקסט.')
        return
      }
      setText(value)
      setTextError(null)
    } catch {
      setTextError('אין גישה ללוח. לחצו לחיצה ארוכה בתיבה ובחרו "הדבק".')
    }
  }

  function openTextMode() {
    setTextMode(true)
    setTextError(null)
  }

  /** "הוסף ידנית" keeps the link (and where it came from) when the import failed. */
  function manualState(): NewRecipeRouteState | undefined {
    if (noRecipe) return { draft: noRecipe }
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

  const fromVideo = noRecipe?.source_type === 'tiktok' || noRecipe?.source_type === 'instagram'

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-2xl font-bold">הוספת מתכון</h1>
        <p className="mt-1 text-stone-600">
          קישור מטיקטוק, מאינסטגרם או מכל אתר מתכונים, או טקסט של מתכון. נסדר את המצרכים והשלבים ותוכלו לערוך לפני השמירה.
        </p>
      </header>

      {!textMode && (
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
          {!noRecipe && (
            <button
              type="button"
              onClick={openTextMode}
              disabled={loading}
              className="min-h-11 self-center px-4 font-semibold text-brand-700 underline disabled:opacity-60"
            >
              📝 יש לי את טקסט המתכון
            </button>
          )}
        </form>
      )}

      {loading && (
        <div role="status" aria-live="polite" className="flex items-center gap-3 rounded-xl bg-white p-4 shadow-sm">
          <span className="size-5 animate-spin rounded-full border-2 border-brand-100 border-t-brand-700" aria-hidden />
          <span className="text-stone-700">קורא את המתכון… זה יכול לקחת כמה שניות.</span>
        </div>
      )}

      {error && !loading && !textMode && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-800">
          {error}
        </div>
      )}

      {noRecipe && !textMode && !loading && (
        <section aria-labelledby="no-recipe-title" className="flex flex-col gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-stone-200">
          <h2 id="no-recipe-title" className="text-lg font-semibold">
            {fromVideo ? 'לא מצאנו מתכון בכיתוב של הסרטון' : 'לא מצאנו מצרכים ושלבים בדף'}
          </h2>
          <p className="text-stone-600">
            {fromVideo
              ? 'הרבה פעמים המתכון נמצא בתגובה מוצמדת או נאמר בסרטון. העתיקו את הטקסט ונסדר אותו בשבילכם, או המשיכו ומלאו בעצמכם.'
              : 'אם המתכון כתוב בדף, העתיקו אותו ונסדר אותו בשבילכם, או המשיכו ומלאו בעצמכם.'}
          </p>
          <p className="truncate text-sm text-stone-500">
            נשמר: <bdi>{noRecipe.title}</bdi>
          </p>
          <button
            type="button"
            onClick={openTextMode}
            className="min-h-12 rounded-xl bg-brand-700 font-semibold text-white active:bg-brand-900"
          >
            📝 הדבקת טקסט המתכון
          </button>
          <button
            type="button"
            onClick={() => goToReview(noRecipe)}
            className="min-h-12 rounded-xl border border-stone-300 bg-white font-semibold text-stone-800 active:bg-stone-100"
          >
            המשך ומלא ידנית
          </button>
        </section>
      )}

      {textMode && (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            submitText()
          }}
          className="flex flex-col gap-3"
        >
          <label htmlFor="recipe-text" className="font-semibold">
            טקסט המתכון
          </label>
          <p id="recipe-text-hint" className="-mt-2 text-sm text-stone-500">
            כיתוב של סרטון, הודעה מוואטסאפ או מתכון מאתר. כדאי שיופיעו בו "מצרכים" ו"אופן הכנה", אבל זה לא חובה.
          </p>
          <textarea
            id="recipe-text"
            ref={textRef}
            dir="auto"
            rows={9}
            value={text}
            aria-describedby="recipe-text-hint"
            onChange={(e) => {
              setText(e.target.value)
              setTextError(null)
            }}
            placeholder={'עוגת שוקולד\nמצרכים:\n2 כוסות קמח\n…\nאופן הכנה:\n1. …'}
            className="w-full rounded-xl border border-stone-300 bg-white p-3 text-base focus:border-brand-500 focus:outline-none"
          />
          {textError && (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-800">
              {textError}
            </div>
          )}
          <div className="flex gap-2">
            {canPaste && (
              <button
                type="button"
                onClick={pasteText}
                className="min-h-12 flex-1 rounded-xl border border-brand-500 bg-white font-semibold text-brand-700 active:bg-brand-100"
              >
                📋 הדבק
              </button>
            )}
            <button
              type="submit"
              disabled={!text.trim()}
              className="min-h-12 flex-1 rounded-xl bg-brand-700 font-semibold text-white active:bg-brand-900 disabled:opacity-60"
            >
              סדר את המתכון
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              setTextMode(false)
              setTextError(null)
            }}
            className="min-h-11 self-center px-4 text-stone-600 underline"
          >
            חזרה
          </button>
        </form>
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
