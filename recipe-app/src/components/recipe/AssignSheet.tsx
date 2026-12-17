// Track B. "שיוך לקטגוריה או לתיקייה" from the recipe page, without opening the edit form.
import { useEffect, useState } from 'react'
import { listFolders, setRecipeGrouping } from '../../lib/api/folders'
import type { Recipe, RecipeFolder } from '../../lib/types'
import FolderSheet from './FolderSheet'
import GroupingPicker from './GroupingPicker'
import Sheet from './Sheet'
import { btnPrimary } from './ui'

export default function AssignSheet({ recipe, onClose, onSaved }: { recipe: Recipe; onClose: () => void; onSaved: (r: Recipe) => void }) {
  const [folders, setFolders] = useState<RecipeFolder[] | null>(null)
  const [categories, setCategories] = useState(recipe.categories)
  const [folderIds, setFolderIds] = useState(recipe.folder_ids)
  const [newFolder, setNewFolder] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    listFolders().then(setFolders, () => setFolders([]))
  }, [])

  async function done() {
    const same = categories.join('|') === recipe.categories.join('|') && folderIds.join('|') === recipe.folder_ids.join('|')
    if (same) return onClose()
    setBusy(true)
    try {
      onSaved(await setRecipeGrouping(recipe.id, { categories, folder_ids: folderIds }))
    } catch {
      setError('השמירה נכשלה. בדוק את החיבור ונסה שוב.')
      setBusy(false)
    }
  }

  if (newFolder)
    return (
      <FolderSheet
        onClose={() => setNewFolder(false)}
        onSaved={(folder) => {
          setFolders((list) => [...(list ?? []), folder])
          setFolderIds((ids) => [...ids, folder.id])
          setNewFolder(false)
        }}
      />
    )

  return (
    <Sheet
      title="שיוך לקטגוריה או לתיקייה"
      onClose={onClose}
      footer={
        <button type="button" className={`${btnPrimary} w-full`} disabled={busy} onClick={done}>
          {busy ? 'שומר…' : 'סיום'}
        </button>
      }
    >
      <GroupingPicker
        categories={categories}
        onCategories={setCategories}
        folders={folders}
        folderIds={folderIds}
        onFolders={setFolderIds}
        onNewFolder={() => setNewFolder(true)}
      />
      {error && (
        <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-800">
          {error}
        </p>
      )}
    </Sheet>
  )
}
