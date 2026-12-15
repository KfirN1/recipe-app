// Track B. "TikTok / Instagram / אתר / שלי" badge.
import type { SourceType } from '../../lib/types'
import { SOURCE_LABEL } from './source'

const COLORS: Record<SourceType, string> = {
  tiktok: 'bg-stone-900 text-white',
  instagram: 'bg-pink-600 text-white',
  website: 'bg-sky-700 text-white',
  manual: 'bg-brand-700 text-white',
  other: 'bg-stone-600 text-white',
}

export default function SourceBadge({ type, className = '' }: { type: SourceType; className?: string }) {
  return (
    <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${COLORS[type]} ${className}`}>
      {SOURCE_LABEL[type]}
    </span>
  )
}
