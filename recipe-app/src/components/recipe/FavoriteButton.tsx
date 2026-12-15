// Track B. Heart toggle; the parent saves the change.
export default function FavoriteButton({
  value,
  onToggle,
  className = '',
}: {
  value: boolean
  onToggle: () => void
  className?: string
}) {
  return (
    <button
      type="button"
      aria-pressed={value}
      aria-label={value ? 'הסר ממועדפים' : 'הוסף למועדפים'}
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        onToggle()
      }}
      className={`inline-flex size-11 shrink-0 items-center justify-center rounded-full text-xl active:scale-90 ${className}`}
    >
      <span aria-hidden className={value ? 'text-red-600' : 'text-stone-400'}>
        {value ? '♥' : '♡'}
      </span>
    </button>
  )
}
