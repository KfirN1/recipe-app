import { useRef, useState, type TouchEvent } from 'react'
import { cachedName, MAX_NAME, setMyName } from '../lib/api/profile'

// The short tour shown the first time the app opens (and from Settings → "איך זה עובד").

interface Slide {
  emoji: string
  title: string
  points: string[]
}

const SLIDES: Slide[] = [
  {
    emoji: '👋',
    title: 'ברוכים הבאים ל"מתכונים"',
    points: [
      'כל המתכונים שלכם במקום אחד: מטיקטוק, מאינסטגרם, מאתרים ומהמטבח של סבתא.',
      'בלי הרשמה ובלי סיסמה. הכול נשמר לבד.',
    ],
  },
  {
    emoji: '➕',
    title: 'מוסיפים מתכון',
    points: [
      'לוחצים "הוספה" ומדביקים קישור לסרטון או לאתר.',
      'אפשר גם להדביק טקסט של מתכון, או לכתוב ידנית.',
      'אנחנו מסדרים לבד את המצרכים והשלבים, ואתם רק בודקים ושומרים.',
    ],
  },
  {
    emoji: '🍳',
    title: 'מבשלים',
    points: [
      'בדף המתכון משנים את מספר המנות, והכמויות מתעדכנות.',
      '"מצב בישול" מציג שלב אחד בכל פעם באותיות גדולות, עם טיימר בלחיצה והמסך נשאר דלוק.',
    ],
  },
  {
    emoji: '🛒',
    title: 'קונים',
    points: [
      'מסמנים במתכון מה חסר, וזה נכנס לרשימת הקניות.',
      'הרשימה מסודרת לפי מחלקות בסופר, ופריט שחוזר על עצמו מתאחד לשורה אחת.',
      'מחקתם בטעות? יש "בטל".',
    ],
  },
  {
    emoji: '👥',
    title: 'משתפים',
    points: [
      'רשימת קניות משותפת לבית: כל מה שמוסיפים או מסמנים מופיע מיד אצל כולם.',
      'שולחים מתכון לחברים, והם שומרים אותו אצלם עם קרדיט.',
      'הכול דרך כפתור "📤 שיתוף".',
    ],
  },
]

export default function Welcome({ onDone }: { onDone: () => void }) {
  const [index, setIndex] = useState(0)
  const [name, setName] = useState(cachedName)
  const touch = useRef<number | null>(null)
  const last = index === SLIDES.length // the extra last page: name + start
  const go = (i: number) => setIndex(Math.max(0, Math.min(SLIDES.length, i)))

  function finish() {
    if (name.trim() && name.trim() !== cachedName()) void setMyName(name).catch(() => {})
    onDone()
  }

  // RTL: swiping right moves forward, like the cook mode.
  const onTouchStart = (e: TouchEvent) => (touch.current = e.touches[0].clientX)
  const onTouchEnd = (e: TouchEvent) => {
    const start = touch.current
    touch.current = null
    if (start === null) return
    const dx = e.changedTouches[0].clientX - start
    if (Math.abs(dx) > 60) go(index + (dx > 0 ? 1 : -1))
  }

  const slide = SLIDES[index]
  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-brand-50"
      role="dialog"
      aria-modal="true"
      aria-label="הסבר על האפליקציה"
      style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-6">
        <div className="flex justify-end pt-2">
          {!last && (
            <button onClick={finish} className="min-h-11 px-3 font-medium text-stone-500">
              דלג
            </button>
          )}
        </div>

        <div className="flex flex-1 flex-col justify-center gap-5 py-4" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
          {last ? (
            <>
              <div className="text-center text-7xl" aria-hidden>
                🎉
              </div>
              <h1 className="text-center text-3xl leading-tight font-bold text-brand-900">זהו, אפשר להתחיל!</h1>
              <label className="flex flex-col gap-2 text-lg">
                <span className="font-semibold">איך לקרוא לכם?</span>
                <span className="text-base text-stone-600">
                  לא חובה. השם מופיע רק למי שאתם משתפים איתו: מי הוסיף מה לרשימה, וקרדיט על מתכונים ששלחתם.
                </span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={MAX_NAME}
                  placeholder="למשל: כפיר"
                  className="min-h-12 rounded-xl border border-stone-300 bg-white px-4 text-lg"
                />
              </label>
            </>
          ) : (
            <>
              <div className="text-center text-7xl" aria-hidden>
                {slide.emoji}
              </div>
              <h1 className="text-center text-3xl leading-tight font-bold text-brand-900">{slide.title}</h1>
              <ul className="flex flex-col gap-3">
                {slide.points.map((p) => (
                  <li key={p} className="flex gap-3 rounded-2xl bg-white p-4 text-lg leading-snug shadow-sm">
                    <span aria-hidden className="text-brand-500">
                      ●
                    </span>
                    <span>{p}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        <div className="flex justify-center gap-2 pb-4" aria-hidden>
          {[...SLIDES, null].map((_, i) => (
            <span key={i} className={`h-2 rounded-full transition-all ${i === index ? 'w-6 bg-brand-700' : 'w-2 bg-brand-100'}`} />
          ))}
        </div>

        <div className="flex gap-3 pb-4">
          {index > 0 && (
            <button
              onClick={() => go(index - 1)}
              className="min-h-14 flex-1 rounded-2xl border-2 border-stone-300 bg-white text-lg font-semibold"
            >
              → הקודם
            </button>
          )}
          <button
            onClick={last ? finish : () => go(index + 1)}
            className="min-h-14 flex-[2] rounded-2xl bg-brand-700 text-lg font-bold text-white active:bg-brand-900"
          >
            {last ? 'יאללה, מתחילים' : index === 0 ? 'בואו נראה איך ←' : 'הבא ←'}
          </button>
        </div>
      </div>
    </div>
  )
}
