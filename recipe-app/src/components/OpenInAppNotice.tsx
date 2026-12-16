import { useState } from 'react'
import { Link } from 'react-router-dom'

/** iPhone/iPad Safari outside the installed app: a different (anonymous) user than the home-screen app. */
function isIosBrowserTab(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean }
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  return ios && nav.standalone !== true
}

/**
 * Shown on a shared link opened in Safari. iPhone never opens links in a home-screen app,
 * so: copy the link here, open the app, paste it there (recipe: "הוספה"; list: "קניות").
 */
export default function OpenInAppNotice({ what }: { what: 'recipe' | 'list' }) {
  const [copied, setCopied] = useState(false)
  if (!isIosBrowserTab()) return null

  async function copy() {
    try {
      await navigator.clipboard.writeText(location.href)
      setCopied(true)
    } catch {
      /* the link is in the address bar anyway */
    }
  }

  const goal = what === 'recipe' ? 'שהמתכון יישמר אצלכם באפליקציה' : 'שהרשימה תופיע אצלכם באפליקציה'
  return (
    <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950">
      <p className="font-bold">📲 נפתח בספארי? כדי {goal}:</p>
      <ol className="mt-2 flex flex-col gap-2 text-[15px] leading-snug">
        <li className="flex items-center gap-2">
          <Step n={1} />
          <button
            type="button"
            onClick={copy}
            className="min-h-11 rounded-full border border-amber-400 bg-white px-4 font-semibold active:bg-amber-100"
          >
            {copied ? 'הקישור הועתק ✓' : '📋 העתקת הקישור'}
          </button>
        </li>
        <li className="flex items-center gap-2">
          <Step n={2} />
          <span>פותחים את "מתכונים" ממסך הבית</span>
        </li>
        <li className="flex items-center gap-2">
          <Step n={3} />
          <span>
            {what === 'recipe'
              ? 'לוחצים "הוספה" ואז "📋 הדבק קישור"'
              : 'לוחצים "קניות" ואז "הצטרפות לרשימה", והרשימה תתווסף לבד'}
          </span>
        </li>
      </ol>
      <p className="mt-3 text-sm">
        עוד אין לכם את האפליקציה?{' '}
        <Link to="/install" className="font-semibold underline">
          ככה מתקינים
        </Link>{' '}
        (או פשוט ממשיכים כאן בספארי).
      </p>
    </div>
  )
}

function Step({ n }: { n: number }) {
  return (
    <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-amber-200 text-sm font-bold">
      {n}
    </span>
  )
}
