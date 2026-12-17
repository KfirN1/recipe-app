// Track C: the shopping list. Same-name items merge into one line, grouped by supermarket
// department (or by recipe), optimistic updates with undo for deletes, offline read from the
// service-worker cache.
// Several lists: tabs at the top switch between my default list, lists I opened and lists
// others shared with me. The open list updates live through Realtime and shows who added what.
// The owner of a list can share it, stop sharing, rename or delete it; a member can leave it.
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  activeList,
  addItems,
  createList,
  createListShare,
  deleteItems,
  deleteList,
  joinSharedList,
  leaveSharedList,
  listItemsWithRecipe,
  listShareLink,
  listTitle,
  MAX_LIST_NAME,
  myId,
  myLists,
  rememberActiveList,
  renameList,
  setCheckedMany,
  stopSharingList,
  subscribeToList,
  type ShoppingItemWithRecipe,
} from '../lib/api/shopping'
import { listShareTokenFromUrl } from '../lib/api/import'
import { cachedName, listPeople, MAX_NAME, setMyName } from '../lib/api/profile'
import type { ShoppingList, ShoppingRouteState } from '../lib/types'
import { buildShareText, splitInput } from '../components/shopping/list'
import { groupLines, type GroupMode, type ShoppingLine } from '../components/shopping/lines'
import { useOnline } from '../components/shopping/useOnline'
import ShoppingRow from '../components/shopping/ShoppingRow'

type Item = ShoppingItemWithRecipe
type Toast = { text: string; undo?: () => void }

const MODE_KEY = 'shopping-group'
const UNDO_MS = 5000

function initialMode(): GroupMode {
  try {
    return localStorage.getItem(MODE_KEY) === 'recipe' ? 'recipe' : 'aisle'
  } catch {
    return 'aisle'
  }
}

const NAME_PROMPT_KEY = 'name-prompt-dismissed'

export default function Shopping() {
  const online = useOnline()
  const [items, setItems] = useState<Item[] | null>(null)
  const [lists, setLists] = useState<ShoppingList[] | null>(null)
  const [me, setMe] = useState<string | null>(null)
  // The tab the user picked; the list on screen is `list` (the picked one, once it loaded).
  const location = useLocation()
  const routeState = location.state as ShoppingRouteState | null
  const [selected, setSelected] = useState<string | null>(() => routeState?.listId ?? activeList()?.id ?? null)
  const [listId, setListId] = useState<string | null>(null)
  // The "new list" / "rename" sheet.
  const [nameSheet, setNameSheet] = useState<{ mode: 'new' | 'rename'; value: string } | null>(null)
  const [people, setPeople] = useState<Map<string, string>>(new Map())
  const [mode, setMode] = useState<GroupMode>(initialMode)
  // The share sheet: one "שיתוף" button, then invite (owner) or plain text.
  const [shareOpen, setShareOpen] = useState(false)
  const [invite, setInvite] = useState<{ listId: string; token: string } | null>(null)
  const [askName, setAskName] = useState(false)
  // On a shared list, someone without a name shows up to the others as "מישהו אחר": ask once.
  const [namePrompt, setNamePrompt] = useState('')
  const [namePromptOff, setNamePromptOff] = useState(() => {
    try {
      return localStorage.getItem(NAME_PROMPT_KEY) === '1'
    } catch {
      return false
    }
  })
  const [nameDraft, setNameDraft] = useState('')
  const [loadError, setLoadError] = useState(false)
  const [draft, setDraft] = useState('')
  const [adding, setAdding] = useState(false)
  const navigate = useNavigate()
  // A message from the join/copy screen starts as the toast.
  const notice = routeState?.notice
  const [toast, setToast] = useState<Toast | null>(notice ? { text: notice } : null)
  const toastTimer = useRef<number | undefined>(undefined)

  const say = useCallback((text: string, undo?: () => void) => {
    setToast({ text, undo })
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), undo ? UNDO_MS : 3000)
  }, [])

  const failed = useCallback(
    () => say(navigator.onLine ? 'משהו השתבש, נסו שוב' : 'אין חיבור לאינטרנט. השינוי לא נשמר'),
    [say],
  )

  // ── delete with undo: rows disappear at once, the server delete waits a few seconds ──
  const pending = useRef<{ items: Item[]; timer: number } | null>(null)
  const hidden = useRef(new Set<string>()) // ids waiting to be deleted: keep them off the screen on reload

  /** Puts items back (after undo or a failed delete), without undoing changes made meanwhile. */
  const restore = useCallback((back: Item[]) => {
    setItems((list) => {
      const ids = new Set((list ?? []).map((i) => i.id))
      return [...(list ?? []), ...back.filter((i) => !ids.has(i.id))]
    })
  }, [])

  const commitPending = useCallback(() => {
    const p = pending.current
    if (!p) return
    pending.current = null
    window.clearTimeout(p.timer)
    const ids = p.items.map((i) => i.id)
    deleteItems(ids)
      .catch(() => {
        restore(p.items)
        failed()
      })
      .finally(() => ids.forEach((id) => hidden.current.delete(id)))
  }, [restore, failed])

  function undo() {
    const p = pending.current
    if (!p) return
    pending.current = null
    window.clearTimeout(p.timer)
    p.items.forEach((i) => hidden.current.delete(i.id))
    restore(p.items)
    setToast(null)
  }

  function removeWithUndo(removed: Item[], message: string) {
    if (removed.length === 0) return
    commitPending()
    removed.forEach((i) => hidden.current.add(i.id))
    const ids = new Set(removed.map((i) => i.id))
    setItems((list) => list?.filter((i) => !ids.has(i.id)) ?? null)
    pending.current = { items: removed, timer: window.setTimeout(commitPending, UNDO_MS) }
    say(message, undo)
  }

  // Leaving the page (or the app) deletes right away.
  useEffect(() => {
    window.addEventListener('pagehide', commitPending)
    return () => {
      window.removeEventListener('pagehide', commitPending)
      commitPending()
      window.clearTimeout(toastTimer.current)
    }
  }, [commitPending])

  // Load on open, again when the connection comes back, and on "נסו שוב".
  // Offline, the service worker answers from its last cached copy (NetworkFirst).
  const [reloadKey, setReloadKey] = useState(0)
  const reload = () => setReloadKey((k) => k + 1)
  useEffect(() => {
    let cancelled = false
    Promise.all([myLists(), myId()])
      .then(async ([all, myUserId]) => {
        const current = all.find((l) => l.id === selected) ?? all[0]
        if (!current) throw new Error('no list')
        const shared = !current.is_owner || current.member_count > 0
        const [rows, names] = await Promise.all([
          listItemsWithRecipe(current.id),
          shared ? listPeople(current.id).catch(() => new Map<string, string>()) : Promise.resolve(new Map<string, string>()),
        ])
        if (cancelled) return
        rememberActiveList(current.id, listTitle(current))
        setMe(myUserId)
        setLists(all)
        setListId(current.id)
        setPeople(names)
        setItems(rows.filter((i) => !hidden.current.has(i.id)))
        setLoadError(false)
      })
      .catch(() => !cancelled && setLoadError(true))
    return () => {
      cancelled = true
    }
  }, [online, reloadKey, selected])

  const list = lists?.find((l) => l.id === listId) ?? null
  // The list behind the picked tab is still loading (its items are not on screen yet).
  const switching = !!list && !!selected && selected !== list.id && !!lists?.some((l) => l.id === selected)

  function pick(id: string) {
    if (id === listId && !switching) return
    commitPending()
    setToast(null)
    setSelected(id)
  }

  // Show the join/copy message once: hide it after a while and drop it from history.
  useEffect(() => {
    if (!notice) return
    toastTimer.current = window.setTimeout(() => setToast(null), 4000)
    navigate('.', { replace: true, state: null })
  }, [notice, navigate])

  // Live updates: reload (debounced) when anyone changes this list. Deletes arrive for every
  // list, with only the row id, so react only to ids that are on the screen.
  const itemIds = useRef(new Set<string>())
  useEffect(() => {
    itemIds.current = new Set((items ?? []).map((i) => i.id))
  }, [items])
  useEffect(() => {
    if (!listId || !online) return
    let timer: number | undefined
    const unsubscribe = subscribeToList(listId, (deletedId) => {
      if (deletedId !== undefined && !itemIds.current.has(deletedId)) return
      window.clearTimeout(timer)
      timer = window.setTimeout(reload, 300)
    })
    // Back to the app: catch up (also notices joining, leaving or the owner stopping the share).
    const onVisible = () => document.visibilityState === 'visible' && reload()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearTimeout(timer)
      unsubscribe()
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [listId, online])

  const groups = useMemo(() => groupLines(items ?? [], mode), [items, mode])
  const checkedCount = items?.filter((i) => i.checked).length ?? 0
  const leftCount = useMemo(
    () => groups.reduce((n, g) => n + g.lines.filter((l) => !l.checked).length, 0),
    [groups],
  )
  const sharedList = !!list && (!list.is_owner || list.member_count > 0)

  function changeMode(m: GroupMode) {
    setMode(m)
    try {
      localStorage.setItem(MODE_KEY, m)
    } catch {
      /* private mode */
    }
  }

  async function toggle(line: ShoppingLine) {
    const checked = !line.checked
    const ids = new Set(line.items.map((i) => i.id))
    const flip = (value: boolean) => setItems((list) => list?.map((i) => (ids.has(i.id) ? { ...i, checked: value } : i)) ?? null)
    flip(checked)
    try {
      await setCheckedMany([...ids], checked)
    } catch {
      flip(!checked)
      failed()
    }
  }

  const remove = (line: ShoppingLine) => removeWithUndo(line.items, `"${line.name}" נמחק`)

  function removeChecked() {
    const done = (items ?? []).filter((i) => i.checked)
    removeWithUndo(done, done.length === 1 ? 'פריט אחד נמחק' : `${done.length} פריטים נמחקו`)
  }

  async function add(e: FormEvent) {
    e.preventDefault()
    const texts = splitInput(draft)
    if (texts.length === 0 || adding) return
    setAdding(true)
    try {
      if (!listId) return
      const created = await addItems(texts, null, listId)
      setItems((list) => [...(list ?? []), ...created.map((c) => ({ ...c, recipe_title: null }))])
      setDraft('')
    } catch {
      failed()
    } finally {
      setAdding(false)
    }
  }

  /**
   * Opens the share sheet. The owner's invite link is prepared now, so the button inside can
   * call navigator.share straight from the tap (iPhone refuses it after a network wait).
   */
  function openShare() {
    setAskName(!cachedName())
    setNameDraft(cachedName())
    setShareOpen(true)
    if (!list || !list.is_owner || invite?.listId === list.id) return
    const forList = list.id
    createListShare(forList)
      .then((share) => setInvite({ listId: forList, token: share.token }))
      .catch(() => {
        setShareOpen(false)
        failed()
      })
  }

  const inviteToken = invite && invite.listId === list?.id ? invite.token : null

  /** Owner: send a link that lets someone join this list or copy it. */
  async function sendInvite() {
    if (!inviteToken || !list) return
    setShareOpen(false)
    if (askName && nameDraft.trim()) void setMyName(nameDraft).catch(() => {})
    const url = listShareLink(inviteToken)
    const text = list.is_default
      ? 'הצטרפו לרשימת הקניות שלי באפליקציית "מתכונים":'
      : `הצטרפו לרשימת הקניות "${list.name}" באפליקציית "מתכונים":`
    if (navigator.share) {
      try {
        await navigator.share({ title: listTitle(list), text, url })
        return
      } catch (err) {
        if ((err as Error).name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(`${text} ${url}`)
      say('הקישור הועתק. שלחו אותו בוואטסאפ')
    } catch {
      say('לא הצלחנו לשתף או להעתיק')
    }
  }

  async function shareText() {
    const text = buildShareText(items ?? [])
    if (!text) return
    setShareOpen(false)
    if (navigator.share) {
      try {
        await navigator.share({ title: 'רשימת קניות', text })
        return
      } catch (err) {
        if ((err as Error).name === 'AbortError') return // the user closed the share sheet
      }
    }
    try {
      await navigator.clipboard.writeText(text)
      say('הרשימה הועתקה. אפשר להדביק בוואטסאפ')
    } catch {
      say('לא הצלחנו לשתף או להעתיק')
    }
  }

  async function stopSharing() {
    if (!list) return
    if (!window.confirm('להפסיק לשתף את הרשימה? הקישור יפסיק לעבוד, והרשימה תיעלם אצל מי שהצטרף.')) return
    try {
      await stopSharingList(list.id)
      setInvite(null)
      say('השיתוף הופסק')
      reload()
    } catch {
      failed()
    }
  }

  async function leave() {
    if (!list) return
    if (!window.confirm(`לעזוב את "${listTitle(list)}"? הרשימה תיעלם אצלכם ותישאר אצל מי ששיתף.`)) return
    try {
      await leaveSharedList(list.id)
      say('עזבתם את הרשימה')
      setSelected(null)
      reload()
    } catch {
      failed()
    }
  }

  async function removeList() {
    if (!list || !list.is_owner || list.is_default) return
    const others = list.member_count > 0 ? ' היא תימחק גם אצל מי שהצטרף.' : ''
    if (!window.confirm(`למחוק את "${list.name}" וכל מה שבה? אי אפשר לבטל את זה.${others}`)) return
    try {
      commitPending()
      await deleteList(list.id)
      say('הרשימה נמחקה')
      setSelected(null)
      reload()
    } catch {
      failed()
    }
  }

  /**
   * A list link copied in Safari (iPhone never opens links in the home-screen app): one tap
   * reads it from the clipboard and joins, and the list opens as a new tab.
   */
  async function joinFromClipboard() {
    let text = ''
    try {
      text = await navigator.clipboard.readText()
    } catch {
      say('אין גישה ללוח. העתיקו את הקישור שוב ונסו שוב')
      return
    }
    const token = listShareTokenFromUrl(text)
    if (!token) {
      say('לא מצאנו קישור לרשימה בלוח. העתיקו את הקישור מההודעה ונסו שוב')
      return
    }
    try {
      const joined = await joinSharedList(token)
      const all = await myLists()
      const added = all.find((l) => l.id === joined)
      setNameSheet(null)
      commitPending()
      setSelected(joined)
      reload()
      say(added && !added.is_owner ? `נוספה הרשימה "${listTitle(added)}"` : 'הרשימה פתוחה')
    } catch (e) {
      say((e as Error).message)
    }
  }

  async function saveName(e: FormEvent) {
    e.preventDefault()
    if (!nameSheet) return
    const name = nameSheet.value.trim()
    if (!name) return
    try {
      if (nameSheet.mode === 'new') {
        const created = await createList(name)
        setNameSheet(null)
        commitPending()
        setSelected(created.id)
        reload()
      } else if (list) {
        await renameList(list.id, name)
        setNameSheet(null)
        reload()
      }
    } catch {
      failed()
    }
  }

  const needsName = sharedList && !!me && !people.has(me) && !cachedName() && !namePromptOff

  async function saveNamePrompt(e: FormEvent) {
    e.preventDefault()
    if (!namePrompt.trim() || !me) return
    try {
      const saved = await setMyName(namePrompt)
      setPeople((p) => new Map(p).set(me, saved))
      say(`תודה, ${saved}! עכשיו כולם יראו מה הוספת`)
    } catch {
      failed()
    }
  }

  function dismissNamePrompt() {
    setNamePromptOff(true)
    try {
      localStorage.setItem(NAME_PROMPT_KEY, '1')
    } catch {
      /* private mode */
    }
  }

  /** Names of the other people who added this line (shared lists only). */
  const addersOf = (line: ShoppingLine) =>
    sharedList ? line.addedBy.filter((id) => id !== me).map((id) => people.get(id) ?? 'מישהו אחר') : []

  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">רשימת קניות</h1>
        <div className="flex items-center gap-2">
          {!online && (
            <span className="rounded-full bg-stone-200 px-3 py-1 text-sm font-medium text-stone-700" role="status">
              📴 אופליין
            </span>
          )}
          <button
            onClick={openShare}
            disabled={!list || !online}
            className="min-h-11 rounded-full border border-brand-700 bg-white px-4 font-semibold text-brand-700 disabled:opacity-40"
          >
            📤 שיתוף
          </button>
        </div>
      </header>

      {lists && (
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]" role="tablist" aria-label="הרשימות שלי">
          {lists.map((l) => {
            const on = l.id === (switching ? selected : listId)
            const open = l.id === listId && items ? leftCount : l.open_count
            return (
              <button
                key={l.id}
                role="tab"
                aria-selected={on}
                onClick={() => pick(l.id)}
                className={`flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-4 font-semibold ${on ? 'bg-brand-700 text-white' : 'border border-stone-300 bg-white text-stone-700'}`}
              >
                {(!l.is_owner || l.member_count > 0) && <span aria-label="משותפת">👥</span>}
                <span className="max-w-40 truncate">{listTitle(l)}</span>
                {open > 0 && (
                  <span className={`rounded-full px-1.5 text-xs ${on ? 'bg-white/25' : 'bg-stone-200'}`}>{open}</span>
                )}
              </button>
            )
          })}
          <button
            onClick={() => setNameSheet({ mode: 'new', value: '' })}
            disabled={!online}
            className="min-h-11 shrink-0 rounded-full border border-dashed border-brand-700 px-4 font-semibold text-brand-700 disabled:opacity-40"
          >
            ＋ רשימה חדשה
          </button>
          <button
            onClick={joinFromClipboard}
            disabled={!online}
            className="min-h-11 shrink-0 rounded-full border border-dashed border-brand-700 px-4 font-semibold text-brand-700 disabled:opacity-40"
          >
            🔗 הצטרפות לרשימה
          </button>
        </div>
      )}

      {list && !switching && !list.is_owner && (
        <div className="flex flex-col gap-2 rounded-2xl bg-brand-100 p-4 text-brand-900">
          <p className="font-semibold">👥 {list.owner_name ? `רשימה ש${list.owner_name} שיתפו איתכם` : 'רשימה ששיתפו איתכם'}</p>
          <p className="text-sm">כל מה שמוסיפים, מוחקים או מסמנים כאן מופיע מיד אצל כל מי שברשימה.</p>
          <button
            onClick={leave}
            className="min-h-11 self-start rounded-xl border border-brand-700 bg-white px-4 font-semibold text-brand-700"
          >
            עזיבת הרשימה
          </button>
        </div>
      )}

      {list && !switching && list.is_owner && list.member_count > 0 && (
        <div className="flex flex-col gap-2 rounded-2xl bg-brand-100 p-4 text-brand-900">
          <p className="font-semibold">
            👥 {list.member_count === 1 ? 'עוד אדם אחד מחובר לרשימה' : `עוד ${list.member_count} אנשים מחוברים לרשימה`}
          </p>
          <p className="text-sm">כל שינוי מופיע מיד אצל כולם.</p>
          <button
            onClick={stopSharing}
            className="min-h-11 self-start rounded-xl border border-brand-700 bg-white px-4 font-semibold text-brand-700"
          >
            הפסקת שיתוף
          </button>
        </div>
      )}

      {list && !switching && list.is_owner && !list.is_default && (
        <div className="flex gap-2">
          <button
            onClick={() => setNameSheet({ mode: 'rename', value: list.name })}
            disabled={!online}
            className="min-h-11 rounded-xl border border-stone-300 bg-white px-4 font-semibold text-stone-700 disabled:opacity-40"
          >
            ✏️ שינוי שם
          </button>
          <button
            onClick={removeList}
            disabled={!online}
            className="min-h-11 rounded-xl border border-stone-300 bg-white px-4 font-semibold text-red-700 disabled:opacity-40"
          >
            🗑️ מחיקת הרשימה
          </button>
        </div>
      )}

      {needsName && (
        <form onSubmit={saveNamePrompt} className="flex flex-col gap-2 rounded-2xl bg-brand-100/60 p-3">
          <label htmlFor="my-name" className="text-sm text-brand-900">
            👋 איך קוראים לך? כך יראו ברשימה המשותפת מי הוסיף מה, במקום "מישהו אחר".
          </label>
          <div className="flex gap-2">
            <input
              id="my-name"
              value={namePrompt}
              onChange={(e) => setNamePrompt(e.target.value)}
              maxLength={MAX_NAME}
              autoComplete="given-name"
              enterKeyHint="done"
              placeholder="השם שלך"
              className="min-h-11 min-w-0 flex-1 rounded-xl border border-stone-300 bg-white px-3 text-base"
            />
            <button type="submit" disabled={!namePrompt.trim()} className="min-h-11 rounded-xl bg-brand-700 px-4 font-semibold text-white disabled:opacity-60">
              שמירה
            </button>
            <button type="button" onClick={dismissNamePrompt} className="min-h-11 px-2 text-sm text-stone-600">
              לא עכשיו
            </button>
          </div>
        </form>
      )}

      <form onSubmit={add} className="flex gap-2">
        <label htmlFor="new-item" className="sr-only">
          פריט חדש
        </label>
        <input
          id="new-item"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="למשל: חלב"
          enterKeyHint="done"
          autoComplete="off"
          className="min-h-12 min-w-0 flex-1 rounded-xl border border-stone-300 bg-white px-3 text-lg focus:border-brand-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!draft.trim() || adding || !list || switching}
          className="min-h-12 shrink-0 rounded-xl bg-brand-700 px-5 text-lg font-semibold text-white disabled:opacity-40"
        >
          הוסף
        </button>
      </form>

      {(switching || (items === null && !loadError)) && <p className="py-8 text-center text-stone-500">טוען…</p>}

      {items === null && loadError && (
        <div className="rounded-xl bg-white p-6 text-center">
          <p className="text-stone-700">{online ? 'לא הצלחנו לטעון את הרשימה.' : 'אין חיבור, ואין עותק שמור של הרשימה.'}</p>
          <button onClick={reload} className="mt-3 min-h-11 rounded-xl px-4 font-semibold text-brand-700">
            נסו שוב
          </button>
        </div>
      )}

      {!switching && items !== null && items.length === 0 && (
        <div className="flex flex-col items-center gap-2 rounded-2xl bg-white px-6 py-10 text-center">
          <span className="text-5xl" aria-hidden>
            🛒
          </span>
          <p className="text-lg font-semibold">הרשימה ריקה</p>
          <p className="text-stone-600">
            הוסיפו פריט למעלה, או פתחו{' '}
            <Link to="/" className="font-semibold text-brand-700 underline">
              מתכון
            </Link>{' '}
            ולחצו "הוסף לרשימת הקניות".
          </p>
        </div>
      )}

      {!switching && items !== null && items.length > 0 && (
        <>
          <div className="flex rounded-xl bg-stone-200/70 p-1" role="radiogroup" aria-label="סידור הרשימה">
            {(
              [
                ['aisle', 'לפי מחלקה'],
                ['recipe', 'לפי מתכון'],
              ] as const
            ).map(([m, label]) => (
              <button
                key={m}
                role="radio"
                aria-checked={mode === m}
                onClick={() => changeMode(m)}
                className={`min-h-10 flex-1 rounded-lg text-base font-semibold ${mode === m ? 'bg-white text-brand-900 shadow-sm' : 'text-stone-600'}`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2">
            <p className="text-sm text-stone-500" aria-live="polite">
              {leftCount === 0 ? 'הכול נקנה! 🎉' : leftCount === 1 ? 'נשאר פריט אחד' : `נשארו ${leftCount} פריטים`}
            </p>
            <button
              onClick={removeChecked}
              disabled={checkedCount === 0}
              className="min-h-11 rounded-xl border border-stone-300 bg-white px-4 font-semibold text-stone-700 disabled:opacity-40"
            >
              🧹 נקה מסומנים{checkedCount > 0 ? ` (${checkedCount})` : ''}
            </button>
          </div>

          {groups.map((g) => (
            <section key={g.key} aria-label={g.title}>
              <h2 className={`mb-1 flex items-center gap-2 text-lg font-bold ${g.done ? 'text-stone-400' : 'text-brand-900'}`}>
                <span aria-hidden>{g.emoji}</span>
                {g.recipeId ? (
                  <Link to={`/recipe/${g.recipeId}`} className="py-2 underline-offset-4 hover:underline">
                    {g.title}
                  </Link>
                ) : (
                  <span className="py-2">{g.title}</span>
                )}
              </h2>
              <ul className="divide-y divide-stone-100 overflow-hidden rounded-2xl bg-white shadow-sm">
                {g.lines.map((line) => (
                  <ShoppingRow
                    key={line.key}
                    line={line}
                    showRecipes={mode === 'aisle'}
                    addedBy={addersOf(line)}
                    onToggle={() => toggle(line)}
                    onDelete={() => remove(line)}
                  />
                ))}
              </ul>
            </section>
          ))}
        </>
      )}

      {shareOpen && (
        <div className="fixed inset-0 z-30 flex items-end bg-black/40" onClick={() => setShareOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="share-title"
            onClick={(e) => e.stopPropagation()}
            className="mx-auto flex w-full max-w-md flex-col gap-3 rounded-t-3xl bg-white p-4"
            style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom))' }}
          >
            <h2 id="share-title" className="text-lg font-bold">
              שיתוף {list ? `"${listTitle(list)}"` : 'הרשימה'}
            </h2>
            {list && !list.is_owner ? (
              <p className="rounded-xl bg-stone-100 px-4 py-3 text-sm text-stone-600">
                רק מי שיצר את הרשימה המשותפת יכול להזמין אליה אנשים נוספים.
              </p>
            ) : (
              <>
                {askName && (
                  <label className="flex flex-col gap-1 text-sm text-stone-600">
                    השם שלכם (כדי שיראו מי הוסיף מה, לא חובה)
                    <input
                      value={nameDraft}
                      onChange={(e) => setNameDraft(e.target.value)}
                      maxLength={MAX_NAME}
                      placeholder="השם שלכם"
                      className="min-h-11 rounded-xl border border-stone-300 px-3 text-base text-stone-900"
                    />
                  </label>
                )}
                <button
                  onClick={sendInvite}
                  disabled={!inviteToken}
                  className="flex min-h-16 flex-col items-start gap-1 rounded-2xl bg-brand-700 px-5 py-3 text-start text-white disabled:opacity-60"
                >
                  <span className="text-lg font-semibold">{inviteToken ? '👥 הזמנה לרשימה משותפת' : 'מכינים קישור…'}</span>
                  <span className="text-sm text-white/90">
                    שולחים קישור. מי שמקבל יכול להצטרף ולערוך איתכם בזמן אמת, או לשמור עותק לעצמו.
                  </span>
                </button>
              </>
            )}
            <button
              onClick={shareText}
              disabled={leftCount === 0}
              className="flex min-h-16 flex-col items-start gap-1 rounded-2xl border border-brand-700 bg-white px-5 py-3 text-start text-brand-900 disabled:opacity-50"
            >
              <span className="text-lg font-semibold">📝 שליחה כטקסט</span>
              <span className="text-sm text-stone-600">
                {leftCount === 0 ? 'אין פריטים פתוחים לשליחה.' : 'רק רשימת הפריטים, כהודעה רגילה. מתאים למי שאין לו את האפליקציה.'}
              </span>
            </button>
            <button onClick={() => setShareOpen(false)} className="min-h-11 rounded-xl font-semibold text-stone-600">
              ביטול
            </button>
          </div>
        </div>
      )}

      {nameSheet && (
        <div className="fixed inset-0 z-30 flex items-end bg-black/40" onClick={() => setNameSheet(null)}>
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="list-name-title"
            onSubmit={saveName}
            onClick={(e) => e.stopPropagation()}
            className="mx-auto flex w-full max-w-md flex-col gap-3 rounded-t-3xl bg-white p-4"
            style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom))' }}
          >
            <h2 id="list-name-title" className="text-lg font-bold">
              {nameSheet.mode === 'new' ? 'רשימה חדשה' : 'שינוי שם הרשימה'}
            </h2>
            {nameSheet.mode === 'new' && (
              <p className="text-sm text-stone-600">
                למשל רשימה לבית, לעבודה או לארוחה מיוחדת. אחרי שתיצרו אותה אפשר לשתף אותה בכפתור השיתוף.
              </p>
            )}
            {nameSheet.mode === 'new' && (
              <button
                type="button"
                onClick={joinFromClipboard}
                className="min-h-11 self-start rounded-xl border border-brand-700 bg-white px-4 font-semibold text-brand-700"
              >
                🔗 קיבלתם קישור? הצטרפות לרשימה
              </button>
            )}
            <label className="flex flex-col gap-1 text-sm text-stone-600">
              שם הרשימה
              <input
                value={nameSheet.value}
                onChange={(e) => setNameSheet({ ...nameSheet, value: e.target.value })}
                maxLength={MAX_LIST_NAME}
                placeholder="למשל: בית"
                autoFocus
                enterKeyHint="done"
                className="min-h-11 rounded-xl border border-stone-300 px-3 text-base text-stone-900"
              />
            </label>
            <button
              type="submit"
              disabled={!nameSheet.value.trim()}
              className="min-h-12 rounded-xl bg-brand-700 text-lg font-semibold text-white disabled:opacity-40"
            >
              {nameSheet.mode === 'new' ? 'יצירת הרשימה' : 'שמירה'}
            </button>
            <button type="button" onClick={() => setNameSheet(null)} className="min-h-11 rounded-xl font-semibold text-stone-600">
              ביטול
            </button>
          </form>
        </div>
      )}

      {toast && (
        <div
          role="status"
          className="fixed inset-x-4 z-20 mx-auto flex max-w-md items-center gap-3 rounded-xl bg-stone-900 py-2 ps-4 pe-2 text-white shadow-lg"
          style={{ bottom: 'calc(5.5rem + env(safe-area-inset-bottom))' }}
        >
          <span className="flex-1 py-1">{toast.text}</span>
          {toast.undo && (
            <button onClick={toast.undo} className="min-h-11 shrink-0 rounded-lg px-4 font-bold text-brand-100 active:bg-white/10">
              ↩ בטל
            </button>
          )}
        </div>
      )}
    </div>
  )
}
