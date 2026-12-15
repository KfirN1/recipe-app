import type { ShoppingItemWithRecipe } from '../../lib/api/shopping'

interface Props {
  item: ShoppingItemWithRecipe
  onToggle: () => void
  onDelete: () => void
}

/** One shopping item: tap anywhere to check it, ✕ to delete. */
export default function ShoppingRow({ item, onToggle, onDelete }: Props) {
  return (
    <li className="flex items-stretch">
      <button
        role="checkbox"
        aria-checked={item.checked}
        onClick={onToggle}
        className="flex min-h-14 flex-1 items-center gap-3 ps-4 pe-2 text-start active:bg-brand-50"
      >
        <span
          aria-hidden
          className={`flex size-7 shrink-0 items-center justify-center rounded-lg border-2 text-base font-bold transition-colors ${
            item.checked ? 'border-brand-700 bg-brand-700 text-white' : 'border-stone-300 bg-white'
          }`}
        >
          {item.checked ? '✓' : ''}
        </span>
        <span className={`text-lg leading-snug ${item.checked ? 'text-stone-400 line-through' : ''}`}>{item.text}</span>
      </button>
      <button
        onClick={onDelete}
        aria-label={`מחק ${item.text}`}
        className="flex w-12 shrink-0 items-center justify-center text-xl text-stone-400 active:bg-red-50 active:text-red-700"
      >
        ✕
      </button>
    </li>
  )
}
