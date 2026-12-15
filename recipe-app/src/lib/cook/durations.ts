// Finds cooking durations in step text ("אופים 20-25 דקות", "חצי שעה", "10 minutes").
// Pure: no DOM, no React. Tested in durations.test.ts.

export interface DurationMatch {
  /** index of the match in the original text */
  index: number
  /** the matched text, e.g. "20-25 דקות" */
  text: string
  /** duration in seconds (upper bound of a range) */
  seconds: number
}

type Unit = 'sec' | 'min' | 'hour'

interface RawMatch extends DurationMatch {
  unit: Unit
}

const UNIT_SECONDS: Record<Unit, number> = { sec: 1, min: 60, hour: 3600 }

// Longest first so "חמש עשרה" wins over "חמש".
const HEBREW_NUMBERS: [string, number][] = [
  ['ארבעים וחמש', 45],
  ['עשרים וחמש', 25],
  ['חמש עשרה', 15],
  ['חמישה עשר', 15],
  ['שתיים עשרה', 12],
  ['שנים עשר', 12],
  ['תשעים', 90],
  ['שישים', 60],
  ['חמישים', 50],
  ['ארבעים', 40],
  ['שלושים', 30],
  ['עשרים', 20],
  ['שתיים', 2],
  ['שניים', 2],
  ['שלושה', 3],
  ['ארבעה', 4],
  ['חמישה', 5],
  ['שישה', 6],
  ['שבעה', 7],
  ['שמונה', 8],
  ['תשעה', 9],
  ['עשרה', 10],
  ['אחת', 1],
  ['אחד', 1],
  ['שתי', 2],
  ['שני', 2],
  ['שלוש', 3],
  ['ארבע', 4],
  ['חמש', 5],
  ['שש', 6],
  ['שבע', 7],
  ['תשע', 9],
  ['עשר', 10],
]

const ENGLISH_NUMBERS: [string, number][] = [
  ['fifteen', 15],
  ['twenty', 20],
  ['thirty', 30],
  ['forty', 40],
  ['one', 1],
  ['two', 2],
  ['three', 3],
  ['four', 4],
  ['five', 5],
  ['six', 6],
  ['seven', 7],
  ['eight', 8],
  ['nine', 9],
  ['ten', 10],
  ['an', 1],
  ['a', 1],
]

const WORD_VALUES = new Map<string, number>([...HEBREW_NUMBERS, ...ENGLISH_NUMBERS])

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Not preceded by a letter or digit (JS \b does not understand Hebrew letters).
const START = String.raw`(?<![\p{L}\p{N}])`
// Not followed by a letter or digit.
const END = String.raw`(?![\p{L}\p{N}])`
// Hebrew one-letter prefixes glued to the word: כ-10 (about), ל-20 (for), ו (and), ב, מ.
const PREFIX = String.raw`(?:[וכלבמ]{1,2}[-־]?\s?)?`
const DIGITS = String.raw`\d+(?:[.,]\d+)?|½`
const WORDS = [...HEBREW_NUMBERS, ...ENGLISH_NUMBERS].map(([w]) => esc(w)).join('|')
const NUM = `(?:${DIGITS}|(?:${WORDS})${END})`
const RANGE_SEP = String.raw`\s*(?:-|–|—|־|עד|או|to|or)\s*`

const UNITS: [string, Unit][] = [
  ['שניות', 'sec'],
  ['שנייה', 'sec'],
  ['שניה', 'sec'],
  ["שנ'", 'sec'],
  ['דקות', 'min'],
  ['דקה', 'min'],
  ["דק'", 'min'],
  ['שעות', 'hour'],
  ['שעה', 'hour'],
  ['seconds', 'sec'],
  ['second', 'sec'],
  ['secs', 'sec'],
  ['sec', 'sec'],
  ['minutes', 'min'],
  ['minute', 'min'],
  ['mins', 'min'],
  ['min', 'min'],
  ['hours', 'hour'],
  ['hour', 'hour'],
  ['hrs', 'hour'],
  ['hr', 'hour'],
]
const UNIT_OF = new Map(UNITS)
const UNIT_RE = UNITS.map(([u]) => esc(u)).join('|')
// "וחצי" / "ורבע" / "and a half" after a number or a unit.
const FRACTION = String.raw`(?:\s*ו[-־]?\s?(חצי|רבע)|\s+and\s+a\s+(half|quarter))?`

/** "10 דקות", "20-25 דקות", "1.5 שעות", "שתי דקות", "2 וחצי שעות", "שעה וחצי" (with a number), "10 minutes" */
const NUMBER_UNIT = new RegExp(
  `${START}${PREFIX}(?<a>${NUM})(?:${RANGE_SEP}(?<b>${NUM}))?(?<f1>${FRACTION})\\s*(?<unit>${UNIT_RE})(?![\\p{L}\\p{N}])(?<f2>${FRACTION})`,
  'giu',
)

/** Hebrew phrases with no digits: "חצי שעה", "רבע שעה", "שעתיים", "שעה", "דקה", "שעה וחצי" */
const HEBREW_PHRASE = new RegExp(
  `${START}${PREFIX}(?<phrase>שלושת רבעי שעה|רבע שעה|חצי שעה|חצי דקה|שעתיים|דקותיים|שעה|דקה)${END}(?<f>${FRACTION})`,
  'gu',
)

/** English phrases: "half an hour", "an hour and a half" is covered by NUMBER_UNIT ("an" = 1). */
const ENGLISH_PHRASE = new RegExp(`${START}(?<phrase>half an hour|half a minute)${END}`, 'giu')

const PHRASE_VALUES: Record<string, [number, Unit]> = {
  'שלושת רבעי שעה': [45, 'min'],
  'רבע שעה': [15, 'min'],
  'חצי שעה': [30, 'min'],
  'חצי דקה': [30, 'sec'],
  'שעתיים': [2, 'hour'],
  'דקותיים': [2, 'min'],
  'שעה': [1, 'hour'],
  'דקה': [1, 'min'],
  'half an hour': [30, 'min'],
  'half a minute': [30, 'sec'],
}

// "דקה" also means "thin": "פרוסה דקה", "שכבה דקה מאוד".
const THIN_BEFORE = /(?:פרוס|שכב|רצוע|צור|קליפ|יריע|חתיכ|פיס|עיס)ה\s*$/u
const THIN_AFTER = /^\s*(?:מאוד|מאד|יותר|ככל)/u

function parseNumber(token: string): number {
  const t = token.trim().toLowerCase()
  if (t === '½') return 0.5
  const word = WORD_VALUES.get(t)
  if (word !== undefined) return word
  return Number(t.replace(',', '.'))
}

function fractionValue(groupText: string | undefined): number {
  if (!groupText) return 0
  return /חצי|half/u.test(groupText) ? 0.5 : /רבע|quarter/u.test(groupText) ? 0.25 : 0
}

function collect(text: string): RawMatch[] {
  const found: RawMatch[] = []

  for (const m of text.matchAll(NUMBER_UNIT)) {
    const g = m.groups!
    const unit = UNIT_OF.get(g.unit.toLowerCase())!
    const upper = parseNumber(g.b ?? g.a) + fractionValue(g.f1) + fractionValue(g.f2)
    if (!Number.isFinite(upper) || upper <= 0) continue
    // An article-like "a"/"an" before a non-English unit is noise.
    if (/^an?$/i.test(g.a) && !/^[a-z]/i.test(g.unit)) continue
    found.push({ index: m.index, text: m[0], seconds: Math.round(upper * UNIT_SECONDS[unit]), unit })
  }

  for (const m of text.matchAll(HEBREW_PHRASE)) {
    const g = m.groups!
    const [value, unit] = PHRASE_VALUES[g.phrase]
    const before = text.slice(0, m.index)
    const after = text.slice(m.index + m[0].length)
    if (g.phrase === 'דקה' && (THIN_BEFORE.test(before) || THIN_AFTER.test(after))) continue
    // "בשעה 18:00" is a time of day.
    if (g.phrase === 'שעה' && /^\s*\d/.test(after)) continue
    // "שעה וחצי", "שעתיים וחצי", "דקה וחצי" add a fraction of the unit; "חצי שעה וחצי" makes no sense.
    const extra = /חצי|רבע/u.test(g.phrase) ? 0 : fractionValue(g.f)
    const total = (value + extra) * UNIT_SECONDS[unit]
    found.push({ index: m.index, text: m[0], seconds: Math.round(total), unit })
  }

  for (const m of text.matchAll(ENGLISH_PHRASE)) {
    const [value, unit] = PHRASE_VALUES[m.groups!.phrase.toLowerCase()]
    found.push({ index: m.index, text: m[0], seconds: value * UNIT_SECONDS[unit], unit })
  }

  return found
}

/** Earliest first; at the same start the longest wins; overlapping matches are dropped. */
function dropOverlaps(matches: RawMatch[]): RawMatch[] {
  const sorted = [...matches].sort((x, y) => x.index - y.index || y.text.length - x.text.length)
  const kept: RawMatch[] = []
  let end = -1
  for (const m of sorted) {
    if (m.index < end) continue
    kept.push(m)
    end = m.index + m.text.length
  }
  return kept
}

/** "שעה ו-20 דקות", "2 hours and 15 minutes" become one timer. */
function mergeCompound(text: string, matches: RawMatch[]): RawMatch[] {
  const out: RawMatch[] = []
  for (const m of matches) {
    const prev = out[out.length - 1]
    if (prev && UNIT_SECONDS[prev.unit] > UNIT_SECONDS[m.unit]) {
      const gap = text.slice(prev.index + prev.text.length, m.index)
      const joined = /^\s*(?:and\s*)?$/i.test(gap) && (/and/i.test(gap) || /^ו/u.test(m.text) || /^\s*ו/u.test(gap))
      const gapWithVav = /^\s*ו[-־]?\s?$/u.test(gap)
      if (joined || gapWithVav) {
        const textEnd = m.index + m.text.length
        out[out.length - 1] = {
          index: prev.index,
          text: text.slice(prev.index, textEnd),
          seconds: prev.seconds + m.seconds,
          unit: m.unit,
        }
        continue
      }
    }
    out.push(m)
  }
  return out
}

/** All durations in a step, in order of appearance. */
export function parseDurations(text: string): DurationMatch[] {
  if (!text) return []
  return mergeCompound(text, dropOverlaps(collect(text))).map(({ index, text, seconds }) => ({ index, text, seconds }))
}

/** 600 -> "10:00", 5400 -> "1:30:00", 45 -> "0:45" */
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.ceil(totalSeconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`
}
