import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { copyLinkForApp, isIosBrowserTab } from '../lib/handoff'

/**
 * The main button of a shared recipe or list page. In iPhone Safari it hands over to the
 * home-screen app (Safari's saves would go to a different, Safari-only user): the button
 * copies the link, and the app's "להמשיך" banner picks it up. Elsewhere it shows `children`,
 * the page's own buttons. "להמשיך כאן בספארי" also shows them.
 */
export default function OpenInAppNotice({
  what,
  label,
  children,
}: {
  what: 'recipe' | 'list'
  label: string
  children: ReactNode
}) {
  const [inSafari] = useState(isIosBrowserTab)
  const [stayHere, setStayHere] = useState(false)
  const [copied, setCopied] = useState<boolean | null>(null)

  if (!inSafari || stayHere) return <>{children}</>

  return (
    <div className="flex flex-col gap-3">
      <button
        type="button"
        onClick={async () => setCopied(await copyLinkForApp())}
        className="min-h-14 rounded-2xl bg-brand-700 px-5 text-lg font-semibold text-white shadow-md active:bg-brand-900"
      >
        {label}
      </button>

      {copied !== null && (
        <div role="status" className="rounded-2xl border border-brand-500 bg-brand-50 p-4 text-brand-900">
          <p className="font-bold">{copied ? '✓ מוכן! עכשיו עוברים לאפליקציה:' : 'כמעט! העתיקו את הכתובת משורת הכתובת, ואז:'}</p>
          <ol className="mt-2 flex flex-col gap-2 text-[15px] leading-snug">
            <li className="flex items-center gap-2">
              <Step n={1} />
              <span>פותחים את "מתכונים" ממסך הבית</span>
            </li>
            <li className="flex items-center gap-2">
              <Step n={2} />
              <span>
                מקישים על הפס הירוק "להמשיך" בראש המסך, ו{what === 'recipe' ? 'המתכון ייפתח לשמירה' : 'הרשימה תתווסף לבד'}
              </span>
            </li>
          </ol>
        </div>
      )}

      <div className="flex flex-col items-center text-sm text-stone-600">
        <p>
          עוד אין לכם את האפליקציה?{' '}
          <Link to="/install" className="font-semibold text-brand-700 underline">
            ככה מתקינים
          </Link>
        </p>
        <button type="button" onClick={() => setStayHere(true)} className="min-h-11 font-semibold text-brand-700 underline">
          או להמשיך כאן בספארי
        </button>
      </div>
    </div>
  )
}

function Step({ n }: { n: number }) {
  return (
    <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-bold">
      {n}
    </span>
  )
}
