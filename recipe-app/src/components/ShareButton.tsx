import { useEffect, useRef, useState } from 'react'
import { createShare, getActiveShare, revokeShare, shareLink } from '../lib/api/share'
import { cachedName, MAX_NAME, setMyName } from '../lib/api/profile'
import { buildRecipeText } from '../lib/recipeText'
import type { Recipe } from '../lib/types'

// One "שיתוף" button that opens a sheet: a link that opens in the other person's app and saves
// the recipe there with credit, or the recipe as plain text. Same pattern as the shopping list.

export default function ShareButton({ recipe }: { recipe: Recipe }) {
  const [open, setOpen] = useState(false)
  const [token, setToken] = useState<string | null>(null)
  const [preparing, setPreparing] = useState(false)
  const [askName, setAskName] = useState(false)
  const [nameDraft, setNameDraft] = useState('')
  const [toast, setToast] = useState<string | null>(null)
  const toastTimer = useRef<number | undefined>(undefined)

  // Know about an existing link up front, so a tap can open the share sheet right away
  // (iOS only allows navigator.share directly inside the tap, not after a slow network call).
  useEffect(() => {
    let cancelled = false
    getActiveShare(recipe.id)
      .then((s) => !cancelled && setToken(s?.token ?? null))
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [recipe.id])

  useEffect(() => () => window.clearTimeout(toastTimer.current), [])

  function showToast(text: string) {
    setToast(text)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 3500)
  }

  function openSheet() {
    setAskName(!cachedName())
    setNameDraft(cachedName())
    setOpen(true)
    if (token || preparing) return
    setPreparing(true)
    createShare(recipe.id)
      .then((s) => setToken(s.token))
      .catch(() => {
        setOpen(false)
        showToast('לא הצלחנו ליצור קישור. בדקו את החיבור ונסו שוב.')
      })
      .finally(() => setPreparing(false))
  }

  async function deliver(data: ShareData, copyText: string, copied: string) {
    setOpen(false)
    if (navigator.share) {
      try {
        await navigator.share(data)
        return
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return // user closed the sheet
        // NotAllowedError (activation expired) and others: fall through to the clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(copyText)
      showToast(copied)
    } catch {
      showToast('לא הצלחנו לשתף או להעתיק.')
    }
  }

  function sendLink() {
    if (!token) return
    if (askName && nameDraft.trim()) void setMyName(nameDraft).catch(() => {})
    const link = shareLink(token)
    const text = `שיתפו איתך את המתכון "${recipe.title}":`
    void deliver({ title: recipe.title, text, url: link }, `${text} ${link}`, 'הקישור הועתק. אפשר להדביק אותו בוואטסאפ.')
  }

  function sendText() {
    const text = buildRecipeText(recipe)
    void deliver({ title: recipe.title, text }, text, 'המתכון הועתק. אפשר להדביק אותו בוואטסאפ.')
  }

  async function onRevoke() {
    if (!token) return
    if (!window.confirm('לבטל את הקישור? מי שקיבל אותו לא יוכל לפתוח אותו יותר. עותקים שכבר נשמרו יישארו אצלם.')) return
    try {
      await revokeShare(token)
      setToken(null)
      setOpen(false)
      showToast('הקישור בוטל.')
    } catch {
      showToast('לא הצלחנו לבטל את הקישור. נסו שוב.')
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={openSheet}
        className="min-h-11 rounded-full bg-brand-700 px-5 font-semibold text-white active:bg-brand-900"
      >
        📤 שיתוף
      </button>

      {open && (
        <div className="fixed inset-0 z-40 flex items-end bg-black/40" onClick={() => setOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="recipe-share-title"
            onClick={(e) => e.stopPropagation()}
            className="mx-auto flex w-full max-w-md flex-col gap-3 rounded-t-3xl bg-white p-4"
            style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom))' }}
          >
            <h2 id="recipe-share-title" className="text-lg font-bold">
              שיתוף המתכון
            </h2>
            {askName && (
              <label className="flex flex-col gap-1 text-sm text-stone-600">
                השם שלכם (יופיע כקרדיט אצל מי שמקבל, לא חובה)
                <input
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  maxLength={MAX_NAME}
                  placeholder="למשל: כפיר"
                  className="min-h-11 rounded-xl border border-stone-300 px-3 text-base text-stone-900"
                />
              </label>
            )}
            <button
              onClick={sendLink}
              disabled={!token}
              className="flex min-h-16 flex-col items-start gap-1 rounded-2xl bg-brand-700 px-5 py-3 text-start text-white disabled:opacity-60"
            >
              <span className="text-lg font-semibold">{token ? '🔗 קישור למתכון' : 'מכינים קישור…'}</span>
              <span className="text-sm text-white/90">
                נפתח באפליקציה של מי שמקבל, והוא יכול לשמור את המתכון אצלו עם קרדיט.
              </span>
            </button>
            <button
              onClick={sendText}
              className="flex min-h-16 flex-col items-start gap-1 rounded-2xl border border-brand-700 bg-white px-5 py-3 text-start text-brand-900"
            >
              <span className="text-lg font-semibold">📝 שליחה כטקסט</span>
              <span className="text-sm text-stone-600">המצרכים והשלבים כהודעה רגילה. מתאים למי שאין לו את האפליקציה.</span>
            </button>
            <div className="flex items-center justify-between gap-2">
              {token ? (
                <button onClick={onRevoke} className="min-h-11 px-2 text-sm text-stone-500 underline">
                  ביטול הקישור
                </button>
              ) : (
                <span />
              )}
              <button onClick={() => setOpen(false)} className="min-h-11 rounded-xl px-4 font-semibold text-stone-600">
                סגירה
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-x-4 z-50 mx-auto max-w-md rounded-xl bg-stone-900/95 px-4 py-3 text-center text-sm text-white shadow-lg"
          style={{ bottom: 'calc(5.5rem + env(safe-area-inset-bottom))' }}
        >
          {toast}
        </div>
      )}
    </>
  )
}
