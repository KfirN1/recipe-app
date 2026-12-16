// Track C: full-screen cooking mode. One step at a time, timers, ingredients sheet, screen kept on.
import { useCallback, useEffect, useMemo, useRef, useState, type TouchEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { getRecipe } from '../lib/api/recipes'
import { addedToLabel, addItems, ingredientText, isSectionRow } from '../lib/api/shopping'
import { ingredientsInStep, scaleIngredient } from '../lib/ingredients'
import type { Ingredient, Recipe } from '../lib/types'
import { useToast } from '../components/recipe/Toast'
import { parseDurations, type DurationMatch } from '../lib/cook/durations'
import { addMinute, dueTimers, markFired, startTimer, type CookTimer } from '../lib/cook/timers'
import { ringAlarm, unlockAudio } from '../lib/cook/alarm'
import { useWakeLock } from '../lib/cook/wakeLock'
import { useSessionState } from '../components/cook/useSessionState'
import StepText from '../components/cook/StepText'
import TimerBar from '../components/cook/TimerBar'
import TimerAlert from '../components/cook/TimerAlert'
import IngredientsSheet from '../components/cook/IngredientsSheet'

const SWIPE_MIN_PX = 60

export default function CookMode() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  // ?x=2: the recipe page asked for double amounts (its servings control).
  const [params] = useSearchParams()
  const rawFactor = Number(params.get('x'))
  const factor = Number.isFinite(rawFactor) && rawFactor > 0 && rawFactor <= 100 ? rawFactor : 1
  const [recipe, setRecipe] = useState<Recipe | null>(null)
  const [error, setError] = useState(false)

  const [step, setStep] = useSessionState(`cook:${id}:step`, 0)
  const [checked, setChecked] = useSessionState<boolean[]>(`cook:${id}:ingredients`, [])
  const [timers, setTimers] = useSessionState<CookTimer[]>(`cook:${id}:timers`, [])
  const [sheetOpen, setSheetOpen] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const [wakeNoteHidden, setWakeNoteHidden] = useState(false)
  const { toast, show } = useToast()
  const wake = useWakeLock(true)
  const touch = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    let cancelled = false
    getRecipe(id)
      .then((r) => !cancelled && setRecipe(r))
      .catch(() => !cancelled && setError(true))
    return () => {
      cancelled = true
    }
  }, [id])

  // Tick while timers exist. Remaining time comes from Date.now(), so a throttled background tab catches up.
  const hasTimers = timers.length > 0
  useEffect(() => {
    if (!hasTimers) return
    const tick = () => setNow(Date.now())
    tick()
    const handle = window.setInterval(tick, 250)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(handle)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [hasTimers])

  // Ring timers that reached zero.
  useEffect(() => {
    if (dueTimers(timers, now).length === 0) return
    setTimers((list) => markFired(list, now))
    ringAlarm()
  }, [now, timers, setTimers])

  const steps = useMemo(() => (recipe?.steps ?? []).map((s) => s.trim()).filter(Boolean), [recipe])
  const total = steps.length
  const current = Math.min(step, Math.max(0, total - 1))
  const text = steps[current] ?? ''
  const matches = useMemo(() => parseDurations(text), [text])
  const ingredients = useMemo(
    () => (recipe?.ingredients ?? []).map((ing) => (isSectionRow(ing) ? ing : scaleIngredient(ing, factor))),
    [recipe, factor],
  )
  const stepIngredients = useMemo(() => ingredientsInStep(text, ingredients).map((i) => ingredients[i]), [text, ingredients])

  const exit = useCallback(() => navigate(`/recipe/${id}`), [navigate, id])
  const go = useCallback((delta: number) => setStep((s) => Math.min(Math.max(0, s + delta), Math.max(0, total - 1))), [setStep, total])

  // Keyboard: arrows follow the reading direction (RTL: left = next).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (sheetOpen) return
      if (e.key === 'ArrowLeft') go(1)
      if (e.key === 'ArrowRight') go(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go, sheetOpen])

  function onTouchStart(e: TouchEvent) {
    const t = e.touches[0]
    touch.current = { x: t.clientX, y: t.clientY }
  }
  function onTouchEnd(e: TouchEvent) {
    const start = touch.current
    touch.current = null
    if (!start) return
    const t = e.changedTouches[0]
    const dx = t.clientX - start.x
    const dy = t.clientY - start.y
    if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < Math.abs(dy) * 1.5) return
    // RTL: the next step comes in from the left, so a swipe to the right moves forward.
    go(dx > 0 ? 1 : -1)
  }

  function start(m: DurationMatch) {
    unlockAudio() // iOS: audio must be unlocked by this tap so the alarm can play later
    const t = Date.now()
    setTimers((list) => [...list, startTimer(m.text, current + 1, m.seconds, t, `${t}-${Math.random().toString(36).slice(2, 7)}`)])
    setNow(t)
  }
  const cancel = useCallback((tid: string) => setTimers((list) => list.filter((t) => t.id !== tid)), [setTimers])
  const plusMinute = useCallback(
    (tid: string) => {
      unlockAudio()
      const t = Date.now()
      setTimers((list) => list.map((x) => (x.id === tid ? addMinute(x, t) : x)))
      setNow(t)
    },
    [setTimers],
  )
  const closeSheet = useCallback(() => setSheetOpen(false), [])

  if (error) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-xl">לא הצלחנו לטעון את המתכון.</p>
        <Link to="/" className="min-h-12 rounded-xl bg-brand-700 px-6 py-3 text-lg font-semibold text-white">
          חזרה למתכונים
        </Link>
      </div>
    )
  }
  if (!recipe) return <p className="p-8 text-center text-xl text-stone-500">טוען…</p>

  const isLast = current >= total - 1
  const showWakeNote = !wakeNoteHidden && (wake === 'unsupported' || wake === 'failed')

  return (
    <div className="mx-auto flex min-h-dvh max-w-2xl flex-col bg-brand-50">
      <header className="flex items-center gap-2 px-2 pt-2">
        <button
          onClick={exit}
          className="flex min-h-12 min-w-12 items-center justify-center rounded-full text-2xl active:bg-brand-100"
          aria-label="יציאה ממצב בישול"
        >
          ✕
        </button>
        <h1 className="line-clamp-2 min-w-0 flex-1 text-lg leading-tight font-bold">{recipe.title}</h1>
        <button
          onClick={() => setSheetOpen(true)}
          className="min-h-12 shrink-0 rounded-full bg-white px-4 text-base font-semibold text-brand-700 shadow-sm"
        >
          🧺 מצרכים
        </button>
      </header>

      {showWakeNote && (
        <div className="mx-4 mt-2 flex items-center gap-2 rounded-xl bg-amber-50 ps-3 text-sm text-amber-900">
          <span className="flex-1 py-2">💡 המכשיר לא מאפשר להשאיר את המסך דלוק. כדאי להאריך את זמן נעילת המסך בהגדרות.</span>
          <button onClick={() => setWakeNoteHidden(true)} className="min-h-11 min-w-11" aria-label="סגור הודעה">
            ✕
          </button>
        </div>
      )}

      <TimerBar timers={timers} now={now} onCancel={cancel} onAddMinute={plusMinute} />

      {total === 0 ? (
        <main className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
          <p className="text-xl">אין שלבים במתכון הזה.</p>
          <button onClick={() => setSheetOpen(true)} className="min-h-12 rounded-xl bg-brand-700 px-6 text-lg font-semibold text-white">
            הצג מצרכים
          </button>
        </main>
      ) : (
        <>
          <div className="px-4 pt-4">
            <p className="text-base font-semibold text-brand-700" aria-live="polite">
              שלב {current + 1} מתוך {total}
            </p>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-brand-100" aria-hidden>
              <div className="h-full rounded-full bg-brand-500 transition-all" style={{ width: `${((current + 1) / total) * 100}%` }} />
            </div>
          </div>

          <main className="flex-1 touch-pan-y px-5 py-6" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
            <StepText key={current} text={text} matches={matches} onStart={start} />
            {stepIngredients.length > 0 && (
              <div className="mt-6 rounded-2xl bg-white p-4 shadow-sm">
                <p className="mb-2 text-sm font-semibold text-stone-500">🧺 בשלב הזה</p>
                <ul className="flex flex-col gap-1 text-lg">
                  {stepIngredients.map((ing, i) => (
                    <li key={i} className="leading-snug">
                      {ing.amount && <span className="font-semibold text-brand-900">{ing.amount} </span>}
                      {ing.name}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </main>
        </>
      )}

      {total > 0 && (
        <nav className="sticky bottom-0 flex gap-3 bg-brand-50 px-4 pt-2" style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }}>
          <button
            onClick={() => go(-1)}
            disabled={current === 0}
            className="min-h-16 flex-1 rounded-2xl border-2 border-stone-300 bg-white text-xl font-semibold disabled:opacity-30"
          >
            → הקודם
          </button>
          {isLast ? (
            <button onClick={exit} className="min-h-16 flex-[2] rounded-2xl bg-green-700 text-xl font-bold text-white">
              סיימתי 🎉
            </button>
          ) : (
            <button onClick={() => go(1)} className="min-h-16 flex-[2] rounded-2xl bg-brand-700 text-xl font-bold text-white">
              הבא ←
            </button>
          )}
        </nav>
      )}

      <IngredientsSheet
        open={sheetOpen}
        ingredients={ingredients}
        checked={checked}
        onToggle={(i) =>
          setChecked((list) => {
            const next = [...list]
            next[i] = !next[i]
            return next
          })
        }
        onClose={closeSheet}
        onAddToShopping={async (items: Ingredient[]) => {
          try {
            // shopping_items.text is max 300 characters.
            await addItems(items.map((i) => ingredientText(i).slice(0, 300)), recipe.id)
            show(items.length === 1 ? `מצרך אחד נוסף ${addedToLabel()}` : `${items.length} מצרכים נוספו ${addedToLabel()}`)
          } catch (e) {
            show('ההוספה לרשימת הקניות נכשלה', { error: true })
            throw e
          }
        }}
      />
      {toast}
      <TimerAlert timers={timers} onDismiss={cancel} onAddMinute={plusMinute} />
    </div>
  )
}
