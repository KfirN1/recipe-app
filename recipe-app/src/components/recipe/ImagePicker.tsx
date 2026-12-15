// Track B. Picks a photo (gallery or camera). The parent uploads it on save, so cancelling leaves no file behind.
import { useEffect, useRef, useState } from 'react'
import RecipeImage from './RecipeImage'
import { btnSecondary } from './ui'

export default function ImagePicker({
  currentUrl,
  file,
  onPick,
  onRemove,
}: {
  /** signed URL of the saved image, if any */
  currentUrl: string | null
  file: File | null
  onPick: (f: File) => void
  onRemove: () => void
}) {
  const ref = useRef<HTMLInputElement>(null)
  // Object URL for the picked file, made in the event handler and revoked when replaced or unmounted.
  const [preview, setPreview] = useState<string | null>(null)
  const replacePreview = (url: string | null) =>
    setPreview((old) => {
      if (old) URL.revokeObjectURL(old)
      return url
    })
  const latest = useRef<string | null>(null)
  useEffect(() => {
    latest.current = preview
  }, [preview])
  useEffect(() => () => {
    if (latest.current) URL.revokeObjectURL(latest.current)
  }, [])

  const shown = (file && preview) || currentUrl
  return (
    <div>
      {shown && <RecipeImage src={shown} alt="תמונת המתכון" className="mb-2 aspect-[4/3] rounded-2xl" />}
      <input
        ref={ref}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) {
            replacePreview(URL.createObjectURL(f))
            onPick(f)
          }
          e.target.value = ''
        }}
      />
      <div className="flex gap-2">
        <button type="button" className={btnSecondary} onClick={() => ref.current?.click()}>
          📷 {shown ? 'החלפת תמונה' : 'הוספת תמונה'}
        </button>
        {shown && (
          <button type="button" className={btnSecondary} onClick={() => {
              replacePreview(null)
              onRemove()
            }}>
            הסרה
          </button>
        )}
      </div>
    </div>
  )
}
