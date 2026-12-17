// Cleans what Tesseract read from a screenshot into plain recipe lines for parseRecipeText.
// Pure (no DOM), so it is tested on real OCR output. A story screenshot also holds the photo
// behind the text, the phone's status bar and the app's buttons: those come out as short,
// low-confidence or Latin fragments, and are dropped here.

export interface OcrWord {
  text: string
  /** 0–100 */
  confidence: number
}
export interface OcrLine {
  words: OcrWord[]
}

const MIN_WORD_CONFIDENCE = 55
const BIDI = /[‎‏‪-‮⁦-⁩]/g
const HEBREW = /[א-ת]/g
const LATIN = /[a-z]/gi

const count = (s: string, re: RegExp) => s.match(re)?.length ?? 0

/** Is most of the text Hebrew? Then Latin fragments are noise (Tesseract reads pictures as "Tan", "DY"). */
function mostlyHebrew(lines: OcrLine[]): boolean {
  let he = 0
  let la = 0
  for (const l of lines)
    for (const w of l.words)
      if (w.confidence >= 60) {
        he += count(w.text, HEBREW)
        la += count(w.text, LATIN)
      }
  return he > la * 2
}

function keepWord(w: OcrWord, hebrew: boolean): string | null {
  const t = w.text.replace(BIDI, '').trim()
  if (!t || w.confidence < MIN_WORD_CONFIDENCE) return null
  if (!/[\p{L}\p{N}]/u.test(t)) return null // only punctuation: | = ~ > \ *.
  if (hebrew && count(t, LATIN) > 0 && count(t, HEBREW) === 0 && !/\d/.test(t)) return null
  if (count(t, HEBREW) === 1 && t.length === 1 && w.confidence < 75) return null // a stray letter
  return t
}

/** Junk at the ends of a line: bars, dashes, dots and the like (keeps "10-" and "מצרכים:"). */
function trimLine(s: string): string {
  return s
    .replace(/^[\s|=~<>\\/*.,;:'"`_\-–—•·]+/, '')
    .replace(/(?<!\d)[\s|=~<>\\/*.,;'"`_\-–—•·]+$/, '')
    .replace(/(?<=\d)[\s|=~<>\\/*.,;'"`_•·]+$/, '')
    .trim()
}

/** The lines worth keeping, in order. */
export function cleanOcrLines(lines: OcrLine[]): string[] {
  const hebrew = mostlyHebrew(lines)
  const out: string[] = []
  for (const line of lines) {
    const words = line.words.map((w) => keepWord(w, hebrew)).filter((w): w is string => w !== null)
    const text = trimLine(words.join(' '))
    const letters = hebrew ? count(text, HEBREW) : count(text, HEBREW) + count(text, LATIN)
    if (letters < 2) continue // "11:45", "5", "ל"
    if (/^send message|^שליחת הודעה|^הוספת תגובה|^add a comment/i.test(text)) continue
    out.push(text)
  }
  return out
}

/** How much good text a reading found: to choose between two readings of the same picture. */
export function readingScore(lines: OcrLine[]): number {
  const hebrew = mostlyHebrew(lines)
  let score = 0
  for (const l of lines) for (const w of l.words) if (keepWord(w, hebrew)) score += w.confidence * w.text.length
  return score / 100
}
