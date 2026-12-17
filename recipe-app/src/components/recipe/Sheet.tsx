// Track B. A bottom sheet: dims the page, closes on the backdrop, ✕ or Escape.
import { useEffect, type ReactNode } from 'react'

export default function Sheet({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
    }
  }, [onClose])

  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-end" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" className="absolute inset-0 bg-black/40" onClick={onClose} aria-label="סגור" tabIndex={-1} />
      <div
        className="relative mx-auto flex max-h-[88dvh] w-full max-w-2xl flex-col rounded-t-3xl bg-white shadow-2xl"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-stone-300" aria-hidden />
        <div className="flex items-center justify-between ps-5 pe-2 pt-1">
          <h2 className="text-xl font-bold">{title}</h2>
          <button type="button" onClick={onClose} className="min-h-12 min-w-12 text-2xl" aria-label="סגור">
            ✕
          </button>
        </div>
        <div className="overflow-y-auto px-5 pb-3">{children}</div>
        {footer && <div className="border-t border-stone-100 px-5 py-3">{footer}</div>}
      </div>
    </div>
  )
}
