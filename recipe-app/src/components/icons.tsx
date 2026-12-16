// Line icons in the bottom bar's style (24×24, round strokes, currentColor).

const base = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const

export function EditIcon({ className = 'size-6' }: { className?: string }) {
  return (
    <svg {...base} className={className}>
      <path d="M16.86 3.49a2.1 2.1 0 0 1 2.97 0l.68.68a2.1 2.1 0 0 1 0 2.97L8.4 19.25 3.75 20.25l1-4.65L16.86 3.49Z" />
      <path d="M14.5 5.85l3.65 3.65" />
    </svg>
  )
}

/** iPhone-style share: a box with an arrow going up. */
export function ShareIcon({ className = 'size-6' }: { className?: string }) {
  return (
    <svg {...base} className={className}>
      <path d="M12 3v12" />
      <path d="M8 6.75 12 3l4 3.75" />
      <path d="M8.5 10H7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2h-1.5" />
    </svg>
  )
}
