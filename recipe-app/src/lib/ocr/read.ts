// Reads the text of a recipe screenshot on the phone, free: Tesseract (tesseract.js), Hebrew and
// English. The picture never leaves the phone. The first time, the reader (~3 MB) and the Hebrew
// language data (~2 MB) download from the jsDelivr CDN; the browser keeps them for next time.
import type { OcrLine } from './clean'
import { cleanOcrLines, readingScore } from './clean'
import { bubblesVersion, darkShare, loadImage, plainVersion } from './image'

export class OcrError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'OcrError'
  }
}

/**
 * The recipe text in the picture, one line per line, cleaned of noise. `onProgress` gets 0..1.
 * Throws OcrError with a Hebrew message.
 */
export async function readRecipeImage(file: Blob, onProgress?: (p: number) => void): Promise<string> {
  if (!file.type.startsWith('image/')) throw new OcrError('זה לא קובץ תמונה. בחרו צילום מסך של המתכון.')
  let img: HTMLImageElement
  try {
    img = await loadImage(file)
  } catch {
    throw new OcrError('לא הצלחנו לפתוח את התמונה. נסו צילום מסך אחר (JPG או PNG).')
  }

  // A story (text in dark bubbles over a photo) gets a second reading of the bubbles alone.
  const versions = [plainVersion(img)]
  if (darkShare(img) > 0.08) versions.push(bubblesVersion(img))

  let stage = 0 // which version is being read; loading counts as the first 10%
  const report = (p: number) => onProgress?.(Math.min(1, 0.1 + ((stage + p) / versions.length) * 0.9))

  let worker: import('tesseract.js').Worker | undefined
  try {
    const { createWorker } = await import('tesseract.js')
    worker = await createWorker(['heb', 'eng'], 1, {
      logger: (m) => {
        if (m.status === 'recognizing text') report(m.progress)
        else if (m.status.startsWith('loading')) onProgress?.(0.1 * m.progress)
      },
    })
    let best: { score: number; lines: OcrLine[] } | null = null
    for (const canvas of versions) {
      const { data } = await worker.recognize(canvas, {}, { blocks: true })
      const lines: OcrLine[] = []
      for (const b of data.blocks ?? [])
        for (const p of b.paragraphs)
          for (const l of p.lines) lines.push({ words: l.words.map((w) => ({ text: w.text, confidence: w.confidence })) })
      const score = readingScore(lines)
      if (!best || score > best.score) best = { score, lines }
      stage++
    }
    const text = best ? cleanOcrLines(best.lines).join('\n') : ''
    if (!text.trim()) throw new OcrError('לא מצאנו טקסט בתמונה. נסו צילום מסך חד יותר, שבו רואים את המתכון.')
    return text
  } catch (e) {
    if (e instanceof OcrError) throw e
    throw new OcrError(
      navigator.onLine
        ? 'קריאת התמונה נכשלה. נסו שוב, או העתיקו את הטקסט מהתמונה והדביקו אותו.'
        : 'בפעם הראשונה צריך אינטרנט כדי להוריד את קורא הטקסט. התחברו ונסו שוב.',
    )
  } finally {
    await worker?.terminate().catch(() => {})
  }
}
