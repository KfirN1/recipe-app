// Track B. Categories (several) and my folders for one recipe: in the edit form and the recipe's
// "שיוך" sheet. Categories the app suggested show ✨, with a note saying why.
import { CATEGORIES, CATEGORY_EMOJI, type RecipeFolder } from '../../lib/types'
import { addChip, chip, folderChip, label } from './ui'

interface Props {
  categories: string[]
  /** categories the app added automatically (shown with ✨) */
  auto?: string[]
  /** "זיהינו אוטומטית" note, e.g. "בגלל: שמנת מתוקה" */
  note?: { title: string; text: string; warn?: boolean } | null
  onCategories: (next: string[], toggled: string) => void
  folders: RecipeFolder[] | null
  folderIds: string[]
  onFolders: (next: string[]) => void
  onNewFolder: () => void
}

export default function GroupingPicker({ categories, auto = [], note, onCategories, folders, folderIds, onFolders, onNewFolder }: Props) {
  // The usual categories, then any of the recipe's own (from older versions or a backup).
  const all = [...CATEGORIES, ...categories.filter((c) => !(CATEGORIES as readonly string[]).includes(c))]
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])

  return (
    <div>
      {note && (
        <div
          className={`mb-3 flex gap-2 rounded-xl border p-3 text-sm ${
            note.warn ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-brand-100 bg-brand-50 text-brand-900'
          }`}
        >
          <span aria-hidden>{note.warn ? '⚠️' : '✨'}</span>
          <span>
            <b>{note.title}</b>
            <br />
            {note.text}
          </span>
        </div>
      )}
      <p className={label}>קטגוריות</p>
      <div className="flex flex-wrap gap-2">
        {all.map((c) => {
          const on = categories.includes(c)
          return (
            <button key={c} type="button" aria-pressed={on} className={chip(on)} onClick={() => onCategories(toggle(categories, c), c)}>
              {CATEGORY_EMOJI[c] && <span aria-hidden className="me-1">{CATEGORY_EMOJI[c]}</span>}
              {c}
              {on && auto.includes(c) && (
                <span className="ms-1" aria-label="נבחר אוטומטית">
                  ✨
                </span>
              )}
            </button>
          )
        })}
      </div>
      <p className={`${label} mt-4`}>התיקיות שלי</p>
      <div className="flex flex-wrap gap-2">
        {folders === null && <span className="text-sm text-stone-500">טוען…</span>}
        {folders?.map((f) => {
          const on = folderIds.includes(f.id)
          return (
            <button key={f.id} type="button" aria-pressed={on} className={folderChip(on)} onClick={() => onFolders(toggle(folderIds, f.id))}>
              <span aria-hidden>{f.emoji}</span> {f.name}
              {on && <span aria-hidden>✓</span>}
            </button>
          )
        })}
        <button type="button" className={addChip} onClick={onNewFolder}>
          ＋ תיקייה חדשה
        </button>
      </div>
    </div>
  )
}
