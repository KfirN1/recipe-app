import { describe, expect, it } from 'vitest'
import { parseRecipeText } from '../../../../supabase/functions/import-recipe/text.ts'
import { cleanOcrLines, readingScore, type OcrLine } from './clean'
import bubblesJson from './fixtures/story-ocr.json?raw'
import plainJson from './fixtures/story-ocr-plain.json?raw'

// Real Tesseract output for an Instagram story screenshot (white text in black bubbles over a
// photo): once on the picture as it is, once after the "text in bubbles" filter (image.ts).
const bubbles: OcrLine[] = JSON.parse(bubblesJson)
const plain: OcrLine[] = JSON.parse(plainJson)

describe('cleanOcrLines', () => {
  it('drops the status bar, picture noise and the app buttons', () => {
    const lines = cleanOcrLines(bubbles)
    expect(lines[0]).toBe('מיני פאי עוף')
    expect(lines).toContain('מצרכים למילוי')
    expect(lines).toContain('לפירה')
    expect(lines).toContain('מבשלים את תפוח האדמה עד')
    expect(lines.join('\n')).not.toMatch(/[a-z]{2}|\||=|Send/i)
    expect(lines.at(-1)).toBe('רק עד שהכל מתייצב ונשאר רך')
  })

  it('the bubbles reading scores higher than the plain one', () => {
    expect(readingScore(bubbles)).toBeGreaterThan(readingScore(plain))
  })

  it('gives the parser a usable recipe', () => {
    const r = parseRecipeText(cleanOcrLines(bubbles).join('\n'))
    expect(r.title).toBe('מיני פאי עוף')
    expect(r.ingredients.map((i) => i.name)).toEqual(expect.arrayContaining(['למילוי:', 'לפירה:', 'עוף טחון', 'תפוח אדמה בינוני']))
    expect(r.ingredients.length).toBeGreaterThanOrEqual(11)
    expect(r.steps[0]).toBe('מבשלים את תפוח האדמה עד שהוא ממש רך')
    expect(r.steps.length).toBeGreaterThanOrEqual(8)
    expect(r.steps.length).toBeLessThanOrEqual(11)
  })
})
