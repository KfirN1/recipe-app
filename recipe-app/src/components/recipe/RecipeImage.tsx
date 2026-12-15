// Track B. Image with a soft placeholder while loading / when the recipe has no picture.
import { useState } from 'react'

export default function RecipeImage({
  src,
  alt,
  className = '',
  eager = false,
}: {
  src: string | null | undefined
  alt: string
  className?: string
  eager?: boolean
}) {
  const [failed, setFailed] = useState(false)
  return (
    <div className={`relative overflow-hidden bg-brand-100 ${className}`}>
      {src && !failed ? (
        <img
          src={src}
          alt={alt}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          onError={() => setFailed(true)}
          className="absolute inset-0 size-full object-cover"
        />
      ) : (
        <span aria-hidden className="absolute inset-0 flex items-center justify-center text-4xl opacity-60">
          🍲
        </span>
      )}
    </div>
  )
}
