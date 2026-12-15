// Track B. Pure image size math, kept apart from image.ts so tests don't load the Supabase client.

export const MAX_IMAGE_SIDE = 1600
export const JPEG_QUALITY = 0.85

/**
 * Pure size math: scale (width, height) down so the long side is at most `max`, keeping the
 * aspect ratio. Never scales up. Always returns whole pixels of at least 1.
 */
export function fitWithin(width: number, height: number, max = MAX_IMAGE_SIDE): { width: number; height: number } {
  if (!(width > 0) || !(height > 0)) throw new Error('invalid image size')
  const scale = Math.min(1, max / Math.max(width, height))
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}
