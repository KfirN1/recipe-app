// Track B. Editable list rows with add / remove / move up / move down (ingredients and steps).
import type { ReactNode } from 'react'
import { move } from './validate'
import { btnIcon, btnSecondary } from './ui'

export default function RowsEditor<T>({
  rows,
  onChange,
  makeEmpty,
  renderRow,
  addLabel,
  numbered = false,
}: {
  rows: T[]
  onChange: (rows: T[]) => void
  makeEmpty: () => T
  renderRow: (row: T, update: (row: T) => void, index: number) => ReactNode
  addLabel: string
  numbered?: boolean
}) {
  const set = (i: number, row: T) => onChange(rows.map((r, j) => (j === i ? row : r)))
  return (
    <div>
      <ol className="space-y-2">
        {rows.map((row, i) => (
          <li key={i} className="flex items-start gap-1">
            {numbered && <span className="w-5 shrink-0 pt-3 text-center text-sm font-semibold text-stone-500">{i + 1}</span>}
            <div className="min-w-0 flex-1">{renderRow(row, (r) => set(i, r), i)}</div>
            <div className="flex shrink-0">
              <button type="button" className={btnIcon} aria-label="הזז למעלה" disabled={i === 0} onClick={() => onChange(move(rows, i, -1))}>
                ↑
              </button>
              <button
                type="button"
                className={btnIcon}
                aria-label="הזז למטה"
                disabled={i === rows.length - 1}
                onClick={() => onChange(move(rows, i, 1))}
              >
                ↓
              </button>
              <button
                type="button"
                className={`${btnIcon} text-red-700`}
                aria-label="מחק שורה"
                onClick={() => onChange(rows.filter((_, j) => j !== i))}
              >
                ×
              </button>
            </div>
          </li>
        ))}
      </ol>
      <button type="button" className={`${btnSecondary} mt-2`} onClick={() => onChange([...rows, makeEmpty()])}>
        ＋ {addLabel}
      </button>
    </div>
  )
}
