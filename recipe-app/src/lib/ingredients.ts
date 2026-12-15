// Ingredient amounts: tidy display ("100 גר" → "100 גרם") and scaling for a different number
// of servings ("2 כוסות" × 1.5 → "3 כוסות"). Pure: tested in ingredients.test.ts.
import type { Ingredient } from './types'

// Short spellings people write in captions, shown in full.
const UNIT_DISPLAY: [RegExp, string][] = [
  [/^(?:גר|גר['׳]|ג['׳]|גרמים)$/, 'גרם'],
  [/^(?:מל|מ"ל|מ״ל|מיליליטר)$/, 'מ״ל'],
  [/^(?:קג|ק"ג|ק״ג)$/, 'ק״ג'],
  [/^(?:g|gr|grams?)$/i, 'גרם'],
  [/^ml$/i, 'מ״ל'],
  [/^kg$/i, 'ק״ג'],
]

// Unit words that can be stuck at the start of the name by older imports ("גר שום").
const STUCK_UNIT_RE = /^(גרמים|גרם|גר['׳]?|ג['׳]|מ"ל|מ״ל|מל|ק"ג|ק״ג|קג|כוסות|כוס|כפות|כף|כפיות|כפית|ליטר|יחידות)\s+(.+)$/

const isNumberOnly = (s: string) => /^[\d.,/½¼¾⅓⅔⅛\s–-]+$/.test(s)

function displayUnit(word: string): string {
  for (const [re, full] of UNIT_DISPLAY) if (re.test(word)) return full
  return word
}

/** Expands short unit spellings inside an amount: "100 גר" → "100 גרם". */
function tidyAmount(amount: string): string {
  return amount
    .trim()
    .split(/\s+/)
    .map((w) => displayUnit(w))
    .join(' ')
}

/** Fixes "100" + "גר שום" (unit stuck in the name) and expands short units. */
export function normalizeIngredient(ing: Ingredient): Ingredient {
  let amount = ing.amount?.trim() || ''
  let name = ing.name.trim()
  if (amount && isNumberOnly(amount)) {
    const m = name.match(STUCK_UNIT_RE)
    if (m) {
      amount = `${amount} ${m[1]}`
      name = m[2]
    }
  }
  return amount ? { name, amount: tidyAmount(amount) } : { name }
}

// ───────────── scaling ─────────────

const FRACTION_CHARS: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125 }
const WORD_FRACTIONS: Record<string, number> = { חצי: 0.5, רבע: 0.25, שליש: 1 / 3 }

// singular ↔ plural for the units people scale most
const PLURALS: [string, string][] = [
  ['כוס', 'כוסות'],
  ['כף', 'כפות'],
  ['כפית', 'כפיות'],
  ['יחידה', 'יחידות'],
  ['חבילה', 'חבילות'],
  ['שקית', 'שקיות'],
  ['קופסה', 'קופסאות'],
  ['פחית', 'פחיות'],
  ['שן', 'שיניים'],
  ['פרוסה', 'פרוסות'],
  ['cup', 'cups'],
]
// A unit with no number counts as one: "כוס קמח".
const LOOSE_UNITS = new Set(['כוס', 'כף', 'כפית', 'שן', 'פחית', 'קופסה', 'חבילה', 'שקית', 'יחידה'])

/** "1", "1.5", "1,5", "1/2", "1 1/2", "1½", "½", "חצי", "1 וחצי" → number; null if not a number. */
function parseNumber(s: string): number | null {
  const t = s.trim()
  let m = t.match(/^(\d+)\s*(?:ו?\s*(חצי|רבע))$/)
  if (m) return Number(m[1]) + WORD_FRACTIONS[m[2]]
  if (WORD_FRACTIONS[t] !== undefined) return WORD_FRACTIONS[t]
  m = t.match(/^(\d+)?\s*([½¼¾⅓⅔⅛])$/)
  if (m) return (m[1] ? Number(m[1]) : 0) + FRACTION_CHARS[m[2]]
  m = t.match(/^(?:(\d+)\s+)?(\d+)\/(\d+)$/)
  if (m && Number(m[3]) !== 0) return (m[1] ? Number(m[1]) : 0) + Number(m[2]) / Number(m[3])
  if (/^\d+(?:[.,]\d+)?$/.test(t)) return Number(t.replace(',', '.'))
  return null
}

const NUM = String.raw`\d+\s*ו?\s*(?:חצי|רבע)|\d+\s+\d+\/\d+|\d+\/\d+|\d*\s*[½¼¾⅓⅔⅛]|\d+(?:[.,]\d+)?|חצי|רבע|שליש`
const LEAD_RE = new RegExp(`^(${NUM})(?:\\s*[-–]\\s*(${NUM}))?(?=\\s|$)\\s*(.*)$`)

/** A number in kitchen style: 1½, 2¼, 0.3 → ⅓, big amounts rounded. */
export function formatQuantity(n: number): string {
  if (n >= 20) return String(Math.round(n / 5) * 5 || Math.round(n))
  if (n >= 10) return String(Math.round(n))
  const whole = Math.floor(n)
  const frac = n - whole
  const options: [number, string][] = [
    [0, ''],
    [0.25, '¼'],
    [1 / 3, '⅓'],
    [0.5, '½'],
    [2 / 3, '⅔'],
    [0.75, '¾'],
    [1, ''],
  ]
  let best = options[0]
  for (const o of options) if (Math.abs(frac - o[0]) < Math.abs(frac - best[0])) best = o
  const w = best[0] === 1 ? whole + 1 : whole
  if (w === 0 && best[1]) return best[1]
  if (w === 0) return '0'
  return `${w}${best[1]}`
}

function fixPlural(unitAndRest: string, value: number): string {
  const [first, ...rest] = unitAndRest.split(/\s+/)
  if (!first) return unitAndRest
  for (const [one, many] of PLURALS) {
    if (value > 1 && first === one) return [many, ...rest].join(' ')
    if (value <= 1 && first === many) return [one, ...rest].join(' ')
  }
  return unitAndRest
}

/**
 * Multiplies the number at the start of an amount. Amounts with no number ("קורט", "לפי הטעם")
 * stay as they are, except a lone unit ("כוס"), which counts as one.
 */
export function scaleAmount(amount: string, factor: number): string {
  const a = amount.trim()
  if (!a || factor === 1) return a
  const m = a.match(LEAD_RE)
  if (m) {
    const from = parseNumber(m[1])
    const to = m[2] ? parseNumber(m[2]) : null
    if (from !== null && (m[2] === undefined || to !== null)) {
      const lo = from * factor
      const qty = to !== null ? `${formatQuantity(lo)}-${formatQuantity(to * factor)}` : formatQuantity(lo)
      const tail = m[3] ? ` ${fixPlural(m[3], to !== null ? to * factor : lo)}` : ''
      return `${qty}${tail}`
    }
  }
  const [first, ...rest] = a.split(/\s+/)
  if (LOOSE_UNITS.has(first)) {
    const value = factor
    return `${formatQuantity(value)} ${fixPlural([first, ...rest].join(' '), value)}`
  }
  return a
}

export function scaleIngredient(ing: Ingredient, factor: number): Ingredient {
  const n = normalizeIngredient(ing)
  if (factor === 1 || !n.amount) return n
  return { ...n, amount: scaleAmount(n.amount, factor) }
}

// ───────────── ingredients mentioned in a step (cook mode) ─────────────

const NOISE = new Set(['של', 'עם', 'או', 'גדול', 'גדולה', 'קטן', 'קטנה', 'טרי', 'טריה', 'קצוץ', 'קצוצה', 'for', 'of', 'fresh'])

/** The word that names an ingredient ("שמן זית" → "שמן"), without plural/feminine endings. */
function stemOf(name: string): string | null {
  const words = name
    .replace(/\(.*?\)/g, ' ')
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter((w) => w.length >= 2 && !NOISE.has(w))
  const w = words[0]
  if (!w) return null
  const stem = w.length >= 4 ? w.replace(/(?:ים|ות|יות|ה|ת|s|es)$/u, '') : w
  return stem.length >= 2 ? stem : w
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Indexes of the ingredients a step talks about: "מוסיפים את הביצים והקמח" → ביצים, קמח. */
export function ingredientsInStep(step: string, ingredients: Ingredient[]): number[] {
  const text = step.toLowerCase()
  const out: number[] = []
  ingredients.forEach((ing, i) => {
    if (!ing.amount && ing.name.trim().endsWith(':')) return // section heading
    const stem = stemOf(ing.name)
    if (!stem) return
    // Hebrew glues ו/ה/ב/ל/מ/ש/כ to the front of words: "והקמח", "בשמן".
    // Short words ("מי") only as whole words, or "מי" would match "מים".
    const end = stem.length < 3 ? '(?![\\p{L}])' : ''
    const re = new RegExp(`(?:^|[^\\p{L}])[והבלמשכ]{0,2}${escapeRe(stem)}${end}`, 'u')
    if (re.test(text)) out.push(i)
  })
  return out
}
