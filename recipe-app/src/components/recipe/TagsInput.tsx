// Track B. Chips input: type a tag and press Enter / comma; tap × to remove.
import { useState } from 'react'
import { dedupeTags, LIMITS, splitTags } from './validate'
import { input } from './ui'

export default function TagsInput({ id, value, onChange }: { id?: string; value: string[]; onChange: (tags: string[]) => void }) {
  const [text, setText] = useState('')

  function commit(raw: string) {
    const parts = splitTags(raw)
    if (parts.every((p) => !p.trim())) return
    onChange(dedupeTags([...value, ...parts.map((p) => p.slice(0, LIMITS.tag))]))
    setText('')
  }

  return (
    <div>
      {value.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-2">
          {value.map((t) => (
            <li key={t} className="inline-flex items-center rounded-full bg-brand-100 ps-3 text-sm text-brand-900">
              #{t}
              <button
                type="button"
                aria-label={`הסר תגית ${t}`}
                onClick={() => onChange(value.filter((x) => x !== t))}
                className="inline-flex size-11 items-center justify-center text-lg"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        id={id}
        value={text}
        enterKeyHint="done"
        placeholder="למשל: מהיר, ילדים, שבת"
        className={input}
        onChange={(e) => {
          const v = e.target.value
          if (/[,،]/.test(v)) commit(v)
          else setText(v)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            commit(text)
          } else if (e.key === 'Backspace' && !text && value.length) onChange(value.slice(0, -1))
        }}
        onBlur={() => commit(text)}
      />
    </div>
  )
}
