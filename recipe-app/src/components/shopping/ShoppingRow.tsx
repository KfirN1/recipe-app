import type { ShoppingLine } from './lines'

interface Props {
  line: ShoppingLine
  /** recipe names under the item (department view) */
  showRecipes: boolean
  /** names of other people who added it (shared list) */
  addedBy: string[]
  onToggle: () => void
  onDelete: () => void
}

/** One line on the list (maybe several merged items): tap anywhere to check it, ✕ to delete. */
export default function ShoppingRow({ line, showRecipes, addedBy, onToggle, onDelete }: Props) {
  const sub = [
    showRecipes && line.recipes.length > 0 ? `מתוך: ${line.recipes.map((r) => r.title).join(', ')}` : '',
    addedBy.length > 0 ? `👤 ${addedBy.join(', ')}` : '',
  ].filter(Boolean)
  const label = line.detail ? `${line.name}, ${line.detail}` : line.name
  return (
    <li className="flex items-stretch">
      <button
        role="checkbox"
        aria-checked={line.checked}
        onClick={onToggle}
        className="flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2 ps-4 pe-2 text-start active:bg-brand-50"
      >
        <span
          aria-hidden
          className={`flex size-7 shrink-0 items-center justify-center rounded-lg border-2 text-base font-bold transition-colors ${
            line.checked ? 'border-brand-700 bg-brand-700 text-white' : 'border-stone-300 bg-white'
          }`}
        >
          {line.checked ? '✓' : ''}
        </span>
        <span className={`flex min-w-0 flex-col ${line.checked ? 'text-stone-400' : ''}`}>
          <span className={`text-lg leading-snug break-words ${line.checked ? 'line-through' : ''}`}>
            {line.name}
            {line.detail && (
              <span className={`ms-2 text-base font-medium ${line.checked ? '' : 'text-brand-700'}`}>{line.detail}</span>
            )}
          </span>
          {sub.length > 0 && <span className="truncate text-xs text-stone-500">{sub.join(' · ')}</span>}
        </span>
      </button>
      <button
        onClick={onDelete}
        aria-label={`מחק ${label}`}
        className="flex w-12 shrink-0 items-center justify-center text-xl text-stone-400 active:bg-red-50 active:text-red-700"
      >
        ✕
      </button>
    </li>
  )
}
