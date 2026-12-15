// Track B owns this file.

/**
 * Resizes to max 1600px and re-encodes as JPEG via canvas, which also strips EXIF (GPS location),
 * then uploads to `${userId}/${uuid}.jpg` in the recipe-images bucket. Returns the storage path.
 */
export async function uploadRecipeImage(_file: File, _userId: string): Promise<string> {
  throw new Error('not implemented yet (track B)')
}
