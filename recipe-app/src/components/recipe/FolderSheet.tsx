// Track B. Create, rename or delete one of my folders. Creating from Home can also add recipes.
import { useState } from 'react'
import { addRecipesToFolder, createFolder, deleteFolder, FOLDER_EMOJIS, FOLDER_NAME_MAX, updateFolder } from '../../lib/api/folders'
import type { Recipe, RecipeFolder } from '../../lib/types'
import Sheet from './Sheet'
import { btnDanger, btnPrimary, btnSecondary, input, label } from './ui'

interface Props {
  /** the folder to edit; absent = a new folder */
  folder?: RecipeFolder
  /** offer "add recipes now" with these (new folder only) */
  recipes?: Recipe[]
  onClose: () => void
  /** after save: the folder, and the ids of recipes that were added to it */
  onSaved: (folder: RecipeFolder, addedIds: string[]) => void
  onDeleted?: (id: string) => void
}

export default function FolderSheet({ folder, recipes, onClose, onSaved, onDeleted }: Props) {
  const [name, setName] = useState(folder?.name ?? '')
  const [emoji, setEmoji] = useState(folder?.emoji ?? FOLDER_EMOJIS[0])
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save() {
    const n = name.trim()
    if (!n) return setError('צריך לתת שם לתיקייה')
    setBusy(true)
    setError(null)
    try {
      const saved = folder ? await updateFolder(folder.id, { name: n, emoji }) : await createFolder(n, emoji)
      const add = (recipes ?? []).filter((r) => picked.has(r.id))
      if (add.length) await addRecipesToFolder(saved.id, add)
      onSaved(saved, add.map((r) => r.id))
    } catch {
      setError('השמירה נכשלה. בדוק את החיבור ונסה שוב.')
      setBusy(false)
    }
  }

  async function remove() {
    if (!folder || !confirm(`למחוק את התיקייה "${folder.name}"? המתכונים עצמם יישארו.`)) return
    setBusy(true)
    try {
      await deleteFolder(folder.id)
      onDeleted?.(folder.id)
    } catch {
      setError('המחיקה נכשלה. בדוק את החיבור ונסה שוב.')
      setBusy(false)
    }
  }

  return (
    <Sheet
      title={folder ? 'עריכת תיקייה' : 'תיקייה חדשה'}
      onClose={onClose}
      footer={
        <div className="flex gap-2">
          <button type="button" className={`${btnPrimary} flex-1`} disabled={busy} onClick={save}>
            {busy ? 'שומר…' : folder ? 'שמירה' : 'יצירת תיקייה'}
          </button>
          {folder ? (
            <button type="button" className={btnDanger} disabled={busy} onClick={remove}>
              מחיקה
            </button>
          ) : (
            <button type="button" className={btnSecondary} onClick={onClose}>
              ביטול
            </button>
          )}
        </div>
      }
    >
      {!folder && <p className="text-sm text-stone-500">התיקייה תופיע בשורת הקטגוריות בראש המסך.</p>}
      <label htmlFor="folder-name" className={`${label} mt-4`}>
        שם התיקייה
      </label>
      <input
        id="folder-name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={FOLDER_NAME_MAX}
        placeholder="למשל: מתכונים לילד"
        enterKeyHint="done"
        className={input}
        onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), save())}
      />
      <p className={`${label} mt-4`}>סמל</p>
      <div className="grid grid-cols-8 gap-1.5" role="radiogroup" aria-label="סמל לתיקייה">
        {FOLDER_EMOJIS.map((e) => (
          <button
            key={e}
            type="button"
            role="radio"
            aria-checked={emoji === e}
            onClick={() => setEmoji(e)}
            className={`flex aspect-square min-h-11 items-center justify-center rounded-xl text-2xl ${
              emoji === e ? 'bg-orange-100 ring-2 ring-orange-500' : 'bg-stone-100'
            }`}
          >
            {e}
          </button>
        ))}
      </div>
      {recipes && recipes.length > 0 && (
        <>
          <p className={`${label} mt-4`}>להוסיף מתכונים עכשיו? (אפשר גם אחר כך)</p>
          <ul className="divide-y divide-stone-100">
            {recipes.map((r) => (
              <li key={r.id}>
                <label className="flex min-h-12 cursor-pointer items-center gap-3">
                  <span className="flex-1">{r.title}</span>
                  <input
                    type="checkbox"
                    className="size-6 shrink-0 accent-brand-700"
                    checked={picked.has(r.id)}
                    onChange={() =>
                      setPicked((s) => {
                        const next = new Set(s)
                        if (next.has(r.id)) next.delete(r.id)
                        else next.add(r.id)
                        return next
                      })
                    }
                  />
                </label>
              </li>
            ))}
          </ul>
        </>
      )}
      {error && (
        <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-800">
          {error}
        </p>
      )}
    </Sheet>
  )
}
