// Track B owns this file.
import { supabase, IMAGE_BUCKET } from './supabase'
import { fitWithin, JPEG_QUALITY } from './imageSize'

export { fitWithin, MAX_IMAGE_SIDE, JPEG_QUALITY } from './imageSize'

type Drawable = { source: CanvasImageSource; width: number; height: number; close: () => void }

async function decode(file: Blob): Promise<Drawable> {
  // createImageBitmap applies the EXIF orientation, so phone photos are not sideways.
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
      return { source: bmp, width: bmp.width, height: bmp.height, close: () => bmp.close() }
    } catch {
      // Some formats (e.g. HEIC on iOS Safari) only decode through <img>. Fall through.
    }
  }
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.decoding = 'async'
    img.src = url
    await img.decode()
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => {} }
  } catch {
    throw new Error('לא הצלחנו לקרוא את התמונה. נסה תמונה אחרת.')
  } finally {
    URL.revokeObjectURL(url)
  }
}

/**
 * Resize to max 1600px on the long side and re-encode as JPEG (quality 0.85). Drawing to a canvas
 * drops all metadata, so EXIF (including GPS location) never leaves the phone.
 */
export async function resizeToJpeg(file: Blob): Promise<Blob> {
  const img = await decode(file)
  try {
    const { width, height } = fitWithin(img.width, img.height)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('canvas unavailable')
    // JPEG has no alpha: paint white under transparent PNGs instead of black.
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, width, height)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img.source, 0, 0, width, height)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY))
    if (!blob) throw new Error('לא הצלחנו לעבד את התמונה.')
    return blob
  } finally {
    img.close()
  }
}

/**
 * Resizes to max 1600px and re-encodes as JPEG via canvas, which also strips EXIF (GPS location),
 * then uploads to `${userId}/${uuid}.jpg` in the recipe-images bucket. Returns the storage path.
 */
export async function uploadRecipeImage(file: File, userId: string): Promise<string> {
  const jpeg = await resizeToJpeg(file)
  const path = `${userId}/${crypto.randomUUID()}.jpg`
  const { error } = await supabase.storage.from(IMAGE_BUCKET).upload(path, jpeg, {
    contentType: 'image/jpeg',
    cacheControl: '31536000',
    upsert: false,
  })
  if (error) throw new Error(`העלאת התמונה נכשלה: ${error.message}`)
  return path
}
