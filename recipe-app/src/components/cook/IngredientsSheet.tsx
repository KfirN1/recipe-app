import { useEffect, useState } from 'react'
import { isSectionRow } from '../../lib/api/shopping'
import type { Ingredient } from '../../lib/types'

interface Props {
  open: boolean
  ingredients: Ingredient[]
  checked: boolean[]
  onToggle: (index: number) => void
  onClose: () => void
  /** Adds these ingredients to the shopping list; resolves when saved, rejects on failure. */
  onAddToShopping?: (items: Ingredient[]) => Promise<void>
}

/** Bottom sheet with the ingredients as a checklist. */
export default function IngredientsSheet({ open, ingredients, checked, onToggle, onClose, onAddToShopping }: Props) {
  const [adding, setAdding] = useState(false)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  const buyable = ingredients.filter((ing) => !isSectionRow(ing))
  // Checked = already in hand / used. The rest is what may be missing.
  const unchecked = ingredients.filter((ing, i) => !isSectionRow(ing) && !checked[i])
  const toAdd = unchecked.length > 0 && unchecked.length < buyable.length ? unchecked : buyable

  async function add() {
    if (!onAddToShopping || toAdd.length === 0) return
    setAdding(true)
    try {
      await onAddToShopping(toAdd)
    } catch {
      /* the page shows the error */
    } finally {
      setAdding(false)
    }
  }

  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-end" role="dialog" aria-modal="true" aria-label="מצרכים">
      <button className="absolute inset-0 bg-black/40" onClick={onClose} aria-label="סגור" tabIndex={-1} />
      <div
        className="relative mx-auto flex max-h-[80dvh] w-full max-w-2xl flex-col rounded-t-3xl bg-white shadow-2xl"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="flex items-center justify-between border-b border-stone-100 ps-5 pe-2 py-2">
          <h2 className="text-xl font-bold">מצרכים</h2>
          <button onClick={onClose} className="min-h-12 min-w-12 text-2xl" aria-label="סגור מצרכים">
            ✕
          </button>
        </div>
        {ingredients.length === 0 ? (
          <p className="p-6 text-center text-stone-500">אין מצרכים במתכון הזה.</p>
        ) : (
          <ul className="overflow-y-auto px-2 py-2">
            {ingredients.map((ing, i) =>
              isSectionRow(ing) ? (
                <li key={i} className="px-3 pt-4 pb-1 text-lg font-semibold text-stone-600">
                  {ing.name}
                </li>
              ) : (
              <li key={i}>
                <label className="flex min-h-14 cursor-pointer items-center gap-4 rounded-xl px-3 active:bg-brand-50">
                  <input
                    type="checkbox"
                    checked={!!checked[i]}
                    onChange={() => onToggle(i)}
                    className="size-6 shrink-0 accent-brand-700"
                  />
                  <span className={`text-xl ${checked[i] ? 'text-stone-400 line-through' : ''}`}>
                    {ing.amount && <span className="font-semibold">{ing.amount} </span>}
                    {ing.name}
                  </span>
                </label>
              </li>
              ),
            )}
          </ul>
        )}
        {onAddToShopping && buyable.length > 0 && (
          <div className="border-t border-stone-100 p-3">
            <button
              type="button"
              onClick={add}
              disabled={adding}
              className="min-h-12 w-full rounded-xl border border-brand-500 bg-white font-semibold text-brand-700 active:bg-brand-100 disabled:opacity-60"
            >
              🛒 {toAdd === unchecked && unchecked.length < buyable.length
                ? `הוסף ${toAdd.length} שלא סומנו לרשימת הקניות`
                : 'הוסף הכל לרשימת הקניות'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
