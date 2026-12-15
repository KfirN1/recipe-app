// Track C: how to add the app to the home screen, per platform.
import { useEffect, useState, type ReactNode } from 'react'
import { detectPlatform, isAndroid, isIos, type Platform } from '../lib/install/platform'
import { promptInstall, useInstallPrompt } from '../lib/install/installPrompt'

/** If Chrome has not offered the install prompt by then, show the manual menu steps. */
const PROMPT_WAIT_MS = 3000

function currentPlatform() {
  return detectPlatform({
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints,
    displayStandalone: window.matchMedia?.('(display-mode: standalone)').matches,
    iosStandalone: (navigator as Navigator & { standalone?: boolean }).standalone,
  })
}

/** The iOS share icon: a square with an arrow up. */
function ShareIcon() {
  return (
    <svg viewBox="0 0 24 24" className="inline size-6 align-[-0.3em] text-sky-600" fill="none" stroke="currentColor" strokeWidth="2" aria-label="שיתוף">
      <path d="M12 3v12M7.5 7.5 12 3l4.5 4.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M8 10H6a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1h-2" strokeLinecap="round" />
    </svg>
  )
}

function AddSquareIcon() {
  return (
    <svg viewBox="0 0 24 24" className="inline size-6 align-[-0.3em]" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <rect x="4" y="4" width="16" height="16" rx="4" />
      <path d="M12 8v8M8 12h8" strokeLinecap="round" />
    </svg>
  )
}

function Steps({ children }: { children: ReactNode }) {
  return <ol className="flex flex-col gap-3">{children}</ol>
}

function Step({ n, children, picture }: { n: number; children: ReactNode; picture?: ReactNode }) {
  return (
    <li className="flex items-start gap-4 rounded-2xl bg-white p-4 shadow-sm">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-700 text-lg font-bold text-white">{n}</span>
      <div className="flex flex-1 flex-col gap-3 pt-1 text-lg leading-snug">
        <div>{children}</div>
        {picture}
      </div>
    </li>
  )
}

/** A small mock of the iOS screen part the user should look for. */
function Mock({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border border-stone-200 bg-stone-50 p-3 text-base text-stone-700">{children}</div>
}

function IosSteps() {
  return (
    <Steps>
      <Step
        n={1}
        picture={
          <Mock>
            <div className="flex items-center justify-around text-stone-400" aria-hidden>
              <span>‹</span>
              <span>›</span>
              <span className="rounded-lg bg-sky-100 p-1 ring-2 ring-sky-500">
                <ShareIcon />
              </span>
              <span>📖</span>
              <span>⧉</span>
            </div>
          </Mock>
        }
      >
        בספארי, לחצו על כפתור השיתוף <ShareIcon /> בסרגל שבתחתית המסך (באייפד: למעלה).
      </Step>
      <Step
        n={2}
        picture={
          <Mock>
            <div className="flex items-center justify-between rounded-lg bg-white px-3 py-2 ring-2 ring-sky-500">
              <span>הוסף למסך הבית</span>
              <AddSquareIcon />
            </div>
          </Mock>
        }
      >
        גללו למטה ברשימה ובחרו <b>"הוסף למסך הבית"</b>.
      </Step>
      <Step
        n={3}
        picture={
          <Mock>
            <div className="flex items-center justify-between">
              <span className="text-stone-400">ביטול</span>
              <span className="font-semibold">הוסף למסך הבית</span>
              <span className="rounded-md px-2 font-bold text-sky-600 ring-2 ring-sky-500">הוסף</span>
            </div>
          </Mock>
        }
      >
        לחצו <b>"הוסף"</b> בפינה העליונה. האייקון "מתכונים" יופיע במסך הבית.
      </Step>
    </Steps>
  )
}

function AndroidManualSteps() {
  return (
    <Steps>
      <Step n={1}>
        בכרום, לחצו על תפריט שלוש הנקודות <b>⋮</b> בפינה העליונה.
      </Step>
      <Step n={2}>
        בחרו <b>"התקנת אפליקציה"</b> או <b>"הוספה למסך הבית"</b>.
      </Step>
      <Step n={3}>
        אשרו עם <b>"התקנה"</b>. האפליקציה תופיע במסך הבית וברשימת האפליקציות.
      </Step>
    </Steps>
  )
}

function AndroidInstall({ waited }: { waited: boolean }) {
  const { canPrompt, installed } = useInstallPrompt()
  const [busy, setBusy] = useState(false)

  if (installed) return <Notice emoji="🎉" title="האפליקציה הותקנה!" text="אפשר לפתוח אותה מהמסך הבית." />

  return (
    <div className="flex flex-col gap-4">
      {canPrompt && (
        <button
          onClick={async () => {
            setBusy(true)
            await promptInstall().catch(() => false)
            setBusy(false)
          }}
          disabled={busy}
          className="min-h-14 rounded-2xl bg-brand-700 px-6 text-xl font-bold text-white shadow disabled:opacity-60"
        >
          📲 התקן אפליקציה
        </button>
      )}
      {!canPrompt && !waited && <p className="text-center text-stone-500">בודקים אם אפשר להתקין ישירות…</p>}
      {(waited || canPrompt) && (
        <details open={!canPrompt} className="group">
          <summary className="min-h-11 cursor-pointer py-2 font-semibold text-brand-700">
            {canPrompt ? 'או התקנה ידנית מהתפריט' : 'התקנה מהתפריט של כרום'}
          </summary>
          <div className="pt-2">
            <AndroidManualSteps />
          </div>
        </details>
      )}
    </div>
  )
}

function Notice({ emoji, title, text }: { emoji: string; title: string; text: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl bg-white p-6 text-center shadow-sm">
      <span className="text-5xl" aria-hidden>
        {emoji}
      </span>
      <p className="text-xl font-bold">{title}</p>
      <div className="text-lg text-stone-600">{text}</div>
    </div>
  )
}

function CopyLink() {
  const [copied, setCopied] = useState(false)
  const url = `${location.origin}${location.pathname}`
  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-white p-4 shadow-sm">
      <code className="block truncate rounded-lg bg-stone-100 px-3 py-2 text-start" dir="ltr">
        {url}
      </code>
      <button
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url)
            setCopied(true)
          } catch {
            setCopied(false)
          }
        }}
        className="min-h-12 rounded-xl border border-brand-700 font-semibold text-brand-700"
      >
        {copied ? 'הקישור הועתק ✓' : 'העתק קישור'}
      </button>
    </div>
  )
}

type Tab = 'ios' | 'android'

export default function InstallHelp() {
  const [{ platform, app }] = useState(currentPlatform)
  const [tab, setTab] = useState<Tab>(isAndroid(platform) ? 'android' : 'ios')
  const [waited, setWaited] = useState(false)

  useEffect(() => {
    const t = window.setTimeout(() => setWaited(true), PROMPT_WAIT_MS)
    return () => window.clearTimeout(t)
  }, [])

  return (
    <div className="flex flex-col gap-5">
      <header>
        <h1 className="text-2xl font-bold">התקנה למסך הבית</h1>
        <p className="mt-1 text-stone-600">כך האפליקציה נפתחת במסך מלא, כמו כל אפליקציה אחרת, ועובדת גם בלי אינטרנט.</p>
      </header>

      <PlatformSection platform={platform} app={app} tab={tab} setTab={setTab} waited={waited} />

      <section className="flex flex-col gap-3 rounded-2xl bg-brand-100/60 p-4">
        <h2 className="text-lg font-bold text-brand-900">שמירת מתכון מטיקטוק או אינסטגרם</h2>
        <p className="text-lg leading-snug">
          <b>באנדרואיד:</b> אחרי ההתקנה, בטיקטוק לוחצים <b>שיתוף</b> ← <b>עוד</b> ובוחרים <b>"מתכונים"</b>. המתכון נפתח ישר באפליקציה.
        </p>
        <p className="text-lg leading-snug">
          <b>באייפון:</b> בטיקטוק לוחצים <b>שיתוף</b> ← <b>העתק קישור</b>, פותחים את האפליקציה, עוברים ל<b>"הוספה"</b> ולוחצים{' '}
          <b>"הדבק קישור"</b>.
        </p>
      </section>
    </div>
  )
}

function PlatformSection({
  platform,
  app,
  tab,
  setTab,
  waited,
}: {
  platform: Platform
  app?: string
  tab: Tab
  setTab: (t: Tab) => void
  waited: boolean
}) {
  if (platform === 'installed') {
    return <Notice emoji="✅" title="האפליקציה כבר מותקנת" text="אתם משתמשים בה מהמסך הבית. אין צורך לעשות דבר." />
  }

  if (platform === 'ios-inapp' || platform === 'android-inapp') {
    const browser = platform === 'ios-inapp' ? 'ספארי' : 'כרום'
    return (
      <div className="flex flex-col gap-4">
        <Notice
          emoji="🧭"
          title={`פתחו את הדף ב${browser}`}
          text={
            <>
              אתם בתוך הדפדפן של {app ?? 'אפליקציה אחרת'}, ומשם אי אפשר להוסיף למסך הבית. לחצו על <b>⋯</b> או <b>⋮</b> בפינה ובחרו{' '}
              <b>"פתח ב{browser}"</b> (או "Open in browser"). אפשר גם להעתיק את הקישור ולהדביק ב{browser}:
            </>
          }
        />
        <CopyLink />
      </div>
    )
  }

  if (platform === 'desktop') {
    return (
      <div className="flex flex-col gap-4">
        <Notice emoji="📱" title="פתחו את הקישור בטלפון" text="האפליקציה נועדה לטלפון. שלחו לעצמכם את הקישור ופתחו אותו בספארי (אייפון) או בכרום (אנדרואיד)." />
        <CopyLink />
        <PlatformTabs tab={tab} setTab={setTab} waited={waited} />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {platform === 'ios-other' && (
        <p className="rounded-xl bg-amber-50 p-3 text-amber-900">
          💡 הכי פשוט להתקין מספארי. בכרום לאייפון אפשר גם: כפתור השיתוף <ShareIcon /> בשורת הכתובת ואז "הוסף למסך הבית".
        </p>
      )}
      {isIos(platform) ? <IosSteps /> : <AndroidInstall waited={waited} />}
    </div>
  )
}

function PlatformTabs({ tab, setTab, waited }: { tab: Tab; setTab: (t: Tab) => void; waited: boolean }) {
  const tabClass = (t: Tab) =>
    `min-h-11 flex-1 rounded-xl font-semibold ${tab === t ? 'bg-white text-brand-700 shadow-sm' : 'text-stone-600'}`
  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-1 rounded-2xl bg-stone-200/70 p-1" role="tablist">
        <button role="tab" aria-selected={tab === 'ios'} className={tabClass('ios')} onClick={() => setTab('ios')}>
          אייפון
        </button>
        <button role="tab" aria-selected={tab === 'android'} className={tabClass('android')} onClick={() => setTab('android')}>
          אנדרואיד
        </button>
      </div>
      {tab === 'ios' ? <IosSteps /> : <AndroidInstall waited={waited} />}
    </div>
  )
}
