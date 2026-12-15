// Track B owns this page.
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import {
  confirmEmailBackup,
  confirmRestore,
  deleteAllData,
  exportAll,
  importAll,
  startEmailBackup,
  startRestore,
} from '../lib/api/account'
import { backupFileName } from '../components/recipe/backup'
import { cachedName, getMyName, MAX_NAME, setMyName } from '../lib/api/profile'
import { useToast } from '../components/recipe/Toast'
import { btnDanger, btnPrimary, btnSecondary, card, input, label } from '../components/recipe/ui'

/** Start fresh after switching or clearing the account: drops in-memory caches and re-runs sign-in. */
function restartApp() {
  location.hash = '#/'
  location.reload()
}

const errText = (e: unknown) => (e instanceof Error ? e.message : 'משהו השתבש. נסה שוב.')

export default function Settings() {
  const { toast, show } = useToast()
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">הגדרות</h1>
      <NameSection show={show} />
      <BackupSection show={show} />
      <RestoreSection />
      <ExportSection show={show} />
      <section className={card}>
        <h2 className="mb-1 text-lg font-semibold">עוד</h2>
        <ul className="divide-y divide-stone-100">
          <li>
            <Link to="/welcome" className="flex min-h-11 items-center justify-between py-2">
              📖 איך זה עובד? (ההסבר מההתחלה) <span aria-hidden>‹</span>
            </Link>
          </li>
          <li>
            <Link to="/install" className="flex min-h-11 items-center justify-between py-2">
              📲 התקנה למסך הבית <span aria-hidden>‹</span>
            </Link>
          </li>
          <li>
            <Link to="/privacy" className="flex min-h-11 items-center justify-between py-2">
              🔒 פרטיות ותנאי שימוש <span aria-hidden>‹</span>
            </Link>
          </li>
        </ul>
      </section>
      <DeleteSection />
      {toast}
    </div>
  )
}

type Show = (text: string, opts?: { error?: boolean }) => void

/** My first name: who added what on a shared list, and credit on recipes I share. */
function NameSection({ show }: { show: Show }) {
  const [saved, setSaved] = useState(cachedName)
  const [name, setName] = useState(cachedName)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let cancelled = false
    getMyName()
      .then((n) => {
        if (cancelled) return
        setSaved(n)
        setName(n)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  async function save(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      const n = await setMyName(name)
      setSaved(n)
      setName(n)
      show(n ? 'השם נשמר' : 'השם הוסר')
    } catch {
      show('השמירה נכשלה. נסו שוב.', { error: true })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Section title="השם שלי">
      <p className="text-sm text-stone-600">
        מופיע רק למי שאתם משתפים איתו: מי הוסיף מה לרשימת הקניות המשותפת, וקרדיט על מתכונים ששלחתם.
      </p>
      <form onSubmit={save} className="flex gap-2">
        <label htmlFor="my-name" className="sr-only">
          השם שלי
        </label>
        <input
          id="my-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={MAX_NAME}
          placeholder="למשל: כפיר"
          className={`${input} min-w-0 flex-1`}
        />
        <button type="submit" disabled={saving || name.trim() === saved} className={btnPrimary}>
          שמירה
        </button>
      </form>
    </Section>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={`${card} space-y-3`}>
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  )
}

const CODE_RE = /^\d{6,10}$/
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Two steps: email → code. Shared by backup and restore. */
function EmailCodeFlow({
  submitLabel,
  onSendCode,
  onVerify,
  initialEmail = '',
  initialStep = 'email',
}: {
  submitLabel: string
  onSendCode: (email: string) => Promise<void>
  onVerify: (email: string, code: string) => Promise<void>
  initialEmail?: string
  initialStep?: 'email' | 'code'
}) {
  const [step, setStep] = useState<'email' | 'code'>(initialStep)
  const [email, setEmail] = useState(initialEmail)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  async function send(e?: FormEvent) {
    e?.preventDefault()
    const clean = email.trim()
    if (!EMAIL_RE.test(clean)) return setError('כתובת המייל לא תקינה')
    setBusy(true)
    setError(null)
    try {
      await onSendCode(clean)
      setStep('code')
      setInfo(`שלחנו קוד ל־${clean}. בדוק גם בתיקיית הספאם.`)
    } catch (err) {
      setError(errText(err))
    } finally {
      setBusy(false)
    }
  }

  async function verify(e: FormEvent) {
    e.preventDefault()
    const clean = code.replace(/\s/g, '')
    if (!CODE_RE.test(clean)) return setError('הקוד מורכב מ־6 ספרות')
    setBusy(true)
    setError(null)
    try {
      await onVerify(email.trim(), clean)
    } catch (err) {
      setError(errText(err))
      setBusy(false)
    }
  }

  return step === 'email' ? (
    <form onSubmit={send} className="space-y-2" noValidate>
      <label className={label}>
        כתובת מייל
        <input
          type="email"
          inputMode="email"
          autoComplete="email"
          dir="ltr"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={`${input} mt-1 text-start`}
          placeholder="name@example.com"
        />
      </label>
      {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
      <button type="submit" disabled={busy} className={`${btnPrimary} w-full`}>
        {busy ? 'שולח…' : submitLabel}
      </button>
    </form>
  ) : (
    <form onSubmit={verify} className="space-y-2" noValidate>
      {info && <p className="text-sm text-stone-600">{info}</p>}
      <label className={label}>
        הקוד מהמייל
        <input
          inputMode="numeric"
          autoComplete="one-time-code"
          dir="ltr"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/[^\d]/g, '').slice(0, 10))}
          className={`${input} mt-1 text-center text-2xl tracking-[0.4em]`}
          placeholder="••••••"
        />
      </label>
      {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
      <button type="submit" disabled={busy} className={`${btnPrimary} w-full`}>
        {busy ? 'בודק…' : 'אישור'}
      </button>
      <div className="flex gap-2">
        <button type="button" disabled={busy} className={`${btnSecondary} flex-1`} onClick={() => send()}>
          שלח קוד שוב
        </button>
        <button
          type="button"
          disabled={busy}
          className={`${btnSecondary} flex-1`}
          onClick={() => {
            setStep('email')
            setCode('')
            setError(null)
          }}
        >
          מייל אחר
        </button>
      </div>
    </form>
  )
}

function BackupSection({ show }: { show: Show }) {
  const user = useAuth().session?.user
  const backedUp = !!user?.email && !user.is_anonymous
  const pending = user?.new_email ?? null

  if (backedUp)
    return (
      <Section title="גיבוי החשבון">
        <p className="rounded-xl bg-green-50 p-3 text-green-900">
          ✓ החשבון מגובה למייל <bdi dir="ltr">{user.email}</bdi>. אפשר לשחזר את המתכונים בכל מכשיר.
        </p>
      </Section>
    )

  return (
    <Section title="גיבוי החשבון">
      <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
        ⚠️ המתכונים שלך שמורים בחשבון אנונימי שקשור למכשיר הזה. <strong>בלי גיבוי, מחיקת האפליקציה, ניקוי נתוני הדפדפן או
        החלפת טלפון יגרמו לאובדן כל המתכונים.</strong> חבר מייל כדי שתוכל לשחזר אותם. לא נשלח לך פרסומות.
      </p>
      <EmailCodeFlow
        key={pending ?? 'none'}
        submitLabel="שלח לי קוד לגיבוי"
        initialEmail={pending ?? ''}
        initialStep={pending ? 'code' : 'email'}
        onSendCode={startEmailBackup}
        onVerify={async (email, code) => {
          await confirmEmailBackup(email, code)
          show('החשבון גובה בהצלחה ✓')
        }}
      />
    </Section>
  )
}

function RestoreSection() {
  const [open, setOpen] = useState(false)
  return (
    <Section title="שחזור ממכשיר אחר">
      <p className="text-sm text-stone-600">
        גיבית את המתכונים במכשיר אחר? הזן את המייל של הגיבוי ונשלח קוד כניסה.
      </p>
      {open ? (
        <>
          <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
            שים לב: המכשיר יעבור לחשבון המגובה. מתכונים שנשמרו במכשיר הזה בלי גיבוי לא יעברו איתו. כדי לשמור אותם, ייצא אותם קודם
            לקובץ ואז ייבא אותו אחרי השחזור.
          </p>
          <EmailCodeFlow
            submitLabel="שלח לי קוד כניסה"
            onSendCode={startRestore}
            onVerify={async (email, code) => {
              await confirmRestore(email, code)
              restartApp()
            }}
          />
        </>
      ) : (
        <button type="button" className={`${btnSecondary} w-full`} onClick={() => setOpen(true)}>
          שחזור חשבון
        </button>
      )}
    </Section>
  )
}

function ExportSection({ show }: { show: Show }) {
  const userId = useAuth().session?.user.id
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)

  async function doExport() {
    setBusy(true)
    try {
      const data = await exportAll()
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = backupFileName()
      document.body.append(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
      show(`יוצאו ${data.recipes.length} מתכונים`)
    } catch {
      show('הייצוא נכשל. בדוק את החיבור ונסה שוב.', { error: true })
    } finally {
      setBusy(false)
    }
  }

  async function doImport(file: File) {
    if (!userId) return
    setBusy(true)
    try {
      let json: unknown
      try {
        json = JSON.parse(await file.text())
      } catch {
        throw new Error('הקובץ אינו קובץ JSON תקין.')
      }
      const res = await importAll(json, userId)
      const skipped = res.skipped ? ` (${res.skipped} פריטים לא תקינים דולגו)` : ''
      show(`יובאו ${res.recipes} מתכונים ו־${res.shoppingItems} פריטי קניות${skipped}`)
    } catch (e) {
      show(e instanceof Error && /[֐-׿]/.test(e.message) ? e.message : 'הייבוא נכשל. נסה שוב.', { error: true })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Section title="ייצוא וייבוא">
      <p className="text-sm text-stone-600">
        שמור עותק של כל המתכונים ורשימת הקניות בקובץ, או טען קובץ כזה. הייבוא מוסיף מתכונים ולא מוחק קיימים. התמונות עצמן לא נכללות
        בקובץ.
      </p>
      <div className="flex gap-2">
        <button type="button" disabled={busy} className={`${btnSecondary} flex-1`} onClick={doExport}>
          ⬇️ ייצוא לקובץ
        </button>
        <button type="button" disabled={busy} className={`${btnSecondary} flex-1`} onClick={() => fileRef.current?.click()}>
          ⬆️ ייבוא מקובץ
        </button>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) doImport(f)
        }}
      />
    </Section>
  )
}

function DeleteSection() {
  const userId = useAuth().session?.user.id
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run() {
    if (!userId) return
    if (!window.confirm('למחוק את כל המתכונים, התמונות ורשימת הקניות? אי אפשר לבטל את זה.')) return
    if (!window.confirm('בטוח? כל הנתונים יימחקו לצמיתות.')) return
    setBusy(true)
    setError(null)
    try {
      await deleteAllData(userId)
      restartApp()
    } catch {
      setError('המחיקה לא הושלמה. בדוק את החיבור ונסה שוב.')
      setBusy(false)
    }
  }

  return (
    <Section title="מחיקת כל הנתונים">
      <p className="text-sm text-stone-600">מוחק מהשרת את כל המתכונים, התמונות ורשימת הקניות, ומתנתק מהחשבון.</p>
      {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
      <button type="button" disabled={busy} onClick={run} className={`${btnDanger} w-full`}>
        {busy ? 'מוחק…' : 'מחק את כל הנתונים'}
      </button>
    </Section>
  )
}
