// Track B. Pure helpers about where a recipe came from.
import type { SourceType } from '../../lib/types'

export const SOURCE_LABEL: Record<SourceType, string> = {
  tiktok: 'TikTok',
  instagram: 'Instagram',
  website: 'אתר',
  manual: 'שלי',
  other: 'קישור',
}

export const isVideoSource = (t: SourceType) => t === 'tiktok' || t === 'instagram'

/** Button text for opening the source. */
export const sourceButtonLabel = (t: SourceType) => (isVideoSource(t) ? 'צפה בסרטון' : 'למתכון המקורי')

/** Host without "www.", or null if the URL is not valid. */
export function sourceHost(url: string | null | undefined): string | null {
  if (!url) return null
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return null
  }
}

/** Guess the source type from a URL (used when a user types a source URL on a recipe). */
export function inferSourceType(url: string | null | undefined): SourceType {
  const host = sourceHost(url)
  if (!host) return 'manual'
  if (host === 'tiktok.com' || host.endsWith('.tiktok.com')) return 'tiktok'
  if (host === 'instagram.com' || host.endsWith('.instagram.com') || host === 'instagr.am') return 'instagram'
  return 'website'
}
