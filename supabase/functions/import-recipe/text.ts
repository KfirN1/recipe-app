// Rule-based recipe extraction from free text: TikTok/Instagram captions, og:description,
// or text the user pasted. Hebrew and English. Pure TS (no Deno, no DOM): it runs in the
// Edge runtime, in vitest and in the browser (the app imports it for pasted text).
// An AI fallback can be added later behind the same `found` flag.

import { cleanText, decodeEntities, splitIngredient } from './parse.ts'

export interface ParsedText {
  /** first line that is not a heading, ingredient or meta line (no hashtags), if any */
  title?: string
  /** lines before the first section (the "story" part of a caption), joined with \n */
  intro: string
  ingredients: { name: string; amount?: string }[]
  steps: string[]
  servings: number | null
  prep_minutes: number | null
  cook_minutes: number | null
  tags: string[]
  /** false when neither ingredients nor steps were found */
  found: boolean
}

const MAX_ROWS = 100

// ───────────── headings ─────────────

const ING_WORDS = String.raw`ה?מצרכים|ה?רכיבים|ה?חומרים|מה צריך|מה צריכים|ingredients?|what you(?:'ll)? need|you(?:'ll)? need`
const STEP_WORDS = String.raw`אופן ה?הכנה|דרך ה?הכנה|שלבי ה?הכנה|ה?שלבים|איך מכינים|ה?הכנה|instructions?|directions?|method|steps|preparation|how to make(?: it)?`
// "מצרכים:", "מצרכים (ל-4 מנות): קמח, …", or the bare word on its own line.
// Also "מצרכים למילוי" / "ingredients for the dough" on its own line, without a colon (screenshots of stories).
const HEADING_RE = new RegExp(
  String.raw`^(${ING_WORDS}|${STEP_WORDS})(?:(?:\s+[^:：\d][^:：]{0,24})?\s*[:：]\s*(.*)|\s+((?:ל|for\s+(?:the\s+)?)[^\d:：.,!?]{2,20})\s*|\s*[?!.]?)$`,
  'i',
)
const ING_HEAD_RE = new RegExp(`^(?:${ING_WORDS})$`, 'i')

/** Puts every inline "מצרכים:" / "אופן הכנה:" on its own line (captions are often one paragraph). */
const INLINE_HEADING_RE = new RegExp(String.raw`\s*(?<![\p{L}])(?<!זמן\s)(${STEP_WORDS}|${ING_WORDS})\s*[:：]`, 'giu')

// ───────────── meta lines: servings, times ─────────────

const NUM = String.raw`\d+(?:[.,]\d+)?`
const UNIT_MIN = String.raw`דק(?:ות|ה)?['׳]?|min(?:ute)?s?\.?`
const UNIT_HOUR = String.raw`שעות|שעה|ש['׳]|hours?|hrs?\.?|h\b`
const DURATION = String.raw`(?:(${NUM})\s*(${UNIT_HOUR})(?:\s*ו?\s*(${NUM})\s*(?:${UNIT_MIN}))?|(${NUM})\s*(${UNIT_MIN})|(חצי שעה|רבע שעה|שעה וחצי|שעה|שעתיים))`

const PREP_RE = new RegExp(String.raw`(?:זמן\s+)?(?:הכנה|prep(?:aration)?(?:\s+time)?)\s*[:：\-–]?\s*${DURATION}`, 'i')
const COOK_RE = new RegExp(
  String.raw`(?:(?:זמן\s+)?(?:בישול|אפייה|אפיה)|cook(?:ing)?(?:\s+time)?|bake(?:\s+time)?)\s*[:：\-–]?\s*${DURATION}|${DURATION}\s*(?:בתנור|באפייה|בסיר|על האש|in the oven)`,
  'i',
)
// \b is ASCII-only in JS, so Hebrew words end with a (?!\p{L}) lookahead instead.
const SERVINGS_RE = /(?:^|[\s(])(?:ל-?|for\s+)?(\d{1,3})\s*(?:מנות|סועדים|אנשים|servings?|portions?|people)(?!\p{L})|(?:serves|yields?|makes|מספיק ל-?|כמות:?)\s*(\d{1,3})/iu
/** A line that is only meta (servings / times), e.g. "הכנה: 15 דק' | בישול: 30 דק'" or "ל-4 מנות". */
const META_ONLY_RE = /^[\s|•·,\-–:]*(?:(?:זמן\s+)?(?:הכנה|בישול|אפייה|אפיה|כולל|prep|cook|bake|total)(?:\s+time)?|serves|yields?|מנות|כמות)(?!\p{L})/iu

function durationMinutes(m: RegExpMatchArray, offset: number): number | null {
  const [h, , hMin, min, , word] = m.slice(offset, offset + 6)
  if (word) return { 'חצי שעה': 30, 'רבע שעה': 15, 'שעה וחצי': 90, שעה: 60, שעתיים: 120 }[word] ?? null
  if (h) return Math.round(Number(h.replace(',', '.')) * 60 + (hMin ? Number(hMin.replace(',', '.')) : 0))
  if (min) return Math.round(Number(min.replace(',', '.')))
  return null
}

function readMeta(line: string, out: Pick<ParsedText, 'servings' | 'prep_minutes' | 'cook_minutes'>) {
  const prep = line.match(PREP_RE)
  if (prep && out.prep_minutes === null) out.prep_minutes = clampMinutes(durationMinutes(prep, 1))
  const cook = line.match(COOK_RE)
  if (cook && out.cook_minutes === null) out.cook_minutes = clampMinutes(durationMinutes(cook, 1) ?? durationMinutes(cook, 7))
  const serv = line.match(SERVINGS_RE)
  if (serv && out.servings === null) {
    const n = Number(serv[1] ?? serv[2])
    if (n >= 1 && n <= 1000) out.servings = n
  }
}

const clampMinutes = (n: number | null) => (n !== null && n >= 0 && n <= 10000 ? n : null)

// ───────────── sections and wrapped lines ─────────────

/** A section of the ingredients on its own line without a colon: "לפירה", "לרוטב", "for the sauce". */
const SECTION_RE =
  /^(?:ל|ול|עבור ה?)(?:ה)?(?:פירה|רוטב|רטבים|ציפוי|בצק|מילוי|קרם|קישוט|הגשה|סירופ|ממרח|תיבול|מרינדה|סלט|טיגון|קרמל|גנאש|שכבה|תחתית|בסיס|פרורים|קראמבל|זילוף|מרק|קציצות|תערובת|טחינה|ויניגרט|דבש|קצפת|פודינג|עוף|בשר|ירקות|אורז|פסטה)(?:\s+\p{L}+)?\s*[:：]?$|^for the \w+(?: \w+)?\s*:?$/iu

/** Words a wrapped line can end on: the sentence goes on in the next line ("…תפוח האדמה עד" / "שהוא רך"). */
const DANGLING_RE = /(?:^|\s)(?:עד|של|את|עם|על|או|ו|כמו|בתוך|לתוך|לפי|מן|מ|ממי|מי|קצת|מעט|בערך|כ|כל|גם|לא|and|or|of|with|to|the|until|about)$|[-–,־]$/i
/** …and words a wrapped line can start with. */
const CONTINUES_RE = /^(?:ו(?!\d)|ש(?=ה|מ|י|ת|נ|א)\p{L}|בערך|לערך|רק |עד |כ-?\d|בערך|and |or |until |for about )/iu

/**
 * Story screenshots and some captions wrap every sentence over two or three short lines, and
 * copying the text (or reading it from the picture) keeps the breaks. Joins a line to the one before
 * when the sentence clearly goes on. Only for short, unpunctuated lines: real one-step-per-line
 * captions stay as they are.
 */
function joinWrapped(lines: string[], kind: 'ing' | 'steps'): string[] {
  if (lines.length < 3) return lines
  const short = lines.filter((l) => l.length <= 34 && !/[.!?]$/.test(l)).length
  if (short / lines.length < 0.7) return lines
  const out: string[] = []
  for (const line of lines) {
    const prev = out[out.length - 1]
    const isSection = /[:：]$/.test(line) || (prev !== undefined && /[:：]$/.test(prev))
    const joins =
      prev !== undefined &&
      !isSection &&
      !NUMBER_RE.test(line) &&
      (DANGLING_RE.test(prev) || (kind === 'steps' && CONTINUES_RE.test(line) && !looksLikeStep(line.replace(/^ו/, ''))) || (kind === 'steps' && /^ו/.test(line)))
    if (joins) out[out.length - 1] = `${prev}${/[-–־]$/.test(prev) ? '' : ' '}${line}`
    else out.push(line)
  }
  return out
}

// ───────────── line cleanup ─────────────

/** Emoji, bullets, check marks and markdown stars at the start of a line. */
const LEAD_RE = /^(?:[\s\p{Extended_Pictographic}\p{Emoji_Modifier}️‍⃣•·▪▫◾◽■□●○◦►▶➤➡→✔✓☑*_~>|-]|\d️?⃣)+/u
const TRAIL_STARS_RE = /[\s*_~]+$/
const NUMBER_RE = /^(?:(?:step|שלב)\s*)?\d{1,2}\s*[.):\-–]\s*(?=\S)/i
const STEP_WORD_RE = /^(?:step|שלב)\s*\d{1,2}\s*[.):\-–]?\s*/i

const PROMO_RE =
  /(?:לינק|קישור)[^.\n]{0,30}ב?ביו(?!\p{L})|link in (?:my )?bio|עקבו|תעקבו|follow (?:me|for|us)|שמרו (?:את )?(?:המתכון|לפעם)|תשמרו|save (?:this|for later)|תייגו|tag (?:a|your) friend|שתפו|share (?:this|with)|לייק|like and|comment\b|הגיבו|קוד הנחה|discount code|לרכישה|למוצר|#ad\b|שיתוף פעולה|collab/iu

const GENERIC_TAGS = new Set([
  'fyp', 'foryou', 'foryoupage', 'fy', 'viral', 'explore', 'explorepage', 'reels', 'reel', 'tiktok', 'trending', 'xyzbca',
  'instagood', 'instafood', 'foodtiktok', 'recipe', 'recipes', 'מתכון', 'מתכונים', 'פוריו', 'ויראלי',
])

function stripLead(line: string): string {
  return line.replace(LEAD_RE, '').replace(TRAIL_STARS_RE, '').trim()
}

// ───────────── main ─────────────

export function parseRecipeText(input: string): ParsedText {
  const out: ParsedText = { intro: '', ingredients: [], steps: [], servings: null, prep_minutes: null, cook_minutes: null, tags: [], found: false }
  if (typeof input !== 'string' || !input.trim()) return out

  let text = decodeEntities(input.slice(0, 20000)).replace(/\r\n?/g, '\n').replace(/[‎‏‪-‮]/g, '')

  // Hashtags → tags, then out of the text.
  const tags = new Set<string>()
  for (const m of text.matchAll(/#([\p{L}\p{N}_]+)/gu)) {
    const t = m[1].replace(/_/g, ' ').trim()
    if (t.length >= 2 && t.length <= 30 && !GENERIC_TAGS.has(t.toLowerCase()) && tags.size < 8) tags.add(t)
  }
  out.tags = [...tags]
  text = text.replace(/#[\p{L}\p{N}_]+/gu, ' ')

  // One-paragraph captions: headings and "1. … 2. …" onto their own lines.
  text = text.replace(INLINE_HEADING_RE, (_m, word: string) => `\n${word}:`)
  if (/(?:^|\s)1[.)]\s/.test(text) && /\s2[.)]\s/.test(text)) text = text.replace(/\s+(?=\d{1,2}[.)]\s+\D)/g, '\n')

  type Mode = 'intro' | 'ing' | 'steps'
  let mode: Mode = 'intro'
  let sawHeading = false
  const intro: string[] = []
  const ingLines: string[] = []
  const stepLines: string[] = []

  for (const raw of text.split('\n')) {
    const line = stripLead(raw.replace(/[ \t]+/g, ' '))
    if (!line) continue
    if (PROMO_RE.test(line) && line.length < 120 && !/\d\s*(?:כוס|כף|גרם|cup|tbsp|g\b)/i.test(line)) continue

    const head = line.match(HEADING_RE)
    // "הכנה: 15 דקות" is a time, not the instructions heading.
    if (head && !(META_ONLY_RE.test(line) && (PREP_RE.test(line) || COOK_RE.test(line)))) {
      sawHeading = true
      readMeta(line, out)
      mode = ING_HEAD_RE.test(head[1]) ? 'ing' : 'steps'
      const rest = stripLead(head[2] ?? '')
      // "מצרכים למילוי": the ingredients that follow are a section "למילוי:".
      if (head[3] && mode === 'ing') ingLines.push(`${head[3].trim()}:`)
      if (rest) {
        if (mode === 'ing') ingLines.push(...splitList(rest))
        else stepLines.push(rest)
      }
      continue
    }

    if (META_ONLY_RE.test(line) || (line.length <= 40 && SERVINGS_RE.test(line) && !/^\d/.test(line))) {
      const before = { ...out }
      readMeta(line, out)
      if (before.servings !== out.servings || before.prep_minutes !== out.prep_minutes || before.cook_minutes !== out.cook_minutes) continue
    }

    if (mode === 'ing' && SECTION_RE.test(line)) {
      ingLines.push(line.replace(/\s*[:：]?$/, ':'))
      continue
    }
    if (mode === 'ing') {
      // A numbered step right after the ingredients, without a heading, starts the steps.
      if (NUMBER_RE.test(line) && !/^\d{1,2}[.)]\s*\d/.test(line) && looksLikeStep(line.replace(NUMBER_RE, ''))) {
        mode = 'steps'
        stepLines.push(line)
        continue
      }
      ingLines.push(...(line.split(',').length >= 3 ? splitList(line) : [line]))
    } else if (mode === 'steps') {
      stepLines.push(line)
    } else {
      readMeta(line, out)
      intro.push(line)
    }
  }

  // No headings at all: guess from the shape of the lines (at least two of a kind).
  if (!sawHeading) {
    const kind = intro.map((l) => (isIngredientLine(l) ? 'ing' : NUMBER_RE.test(l) || STEP_WORD_RE.test(l) ? 'step' : 'text'))
    const useIng = kind.filter((k) => k === 'ing').length >= 2
    const useSteps = kind.filter((k) => k === 'step').length >= 2
    if (useIng || useSteps) {
      const rest: string[] = []
      intro.forEach((l, i) => {
        if (useIng && kind[i] === 'ing') ingLines.push(l)
        else if (useSteps && kind[i] === 'step') stepLines.push(l)
        else rest.push(l)
      })
      intro.splice(0, intro.length, ...rest)
    }
  }

  out.ingredients = joinWrapped(ingLines, 'ing')
    .map((l) => (isSubheading(l) ? { name: cleanText(l.replace(/\s*[:：]\s*$/, ':'), 300) } : splitLoose(l.replace(/^\d{1,2}[.)]\s+(?=\d)/, ''))))
    .map((i) => (i.name.endsWith(':') ? i : { ...i, name: i.name.replace(/\s*\.+$/, '') }))
    .filter((i) => i.name && i.name !== ':')
    .slice(0, MAX_ROWS)

  out.steps = joinWrapped(stepLines, 'steps')
    .flatMap((l) => (l.length > 160 ? splitSentences(l) : [l]))
    .map((l) => cleanText(l.replace(STEP_WORD_RE, '').replace(NUMBER_RE, ''), 2000))
    .filter(Boolean)
    .slice(0, MAX_ROWS)

  const title = intro.find((l) => !META_ONLY_RE.test(l))
  if (title) out.title = cleanText(title, 200)
  out.intro = intro.join('\n').slice(0, 5000)
  out.found = out.ingredients.some((i) => !i.name.endsWith(':')) || out.steps.length > 0
  return out
}

/** "קמח, סוכר, 2 ביצים" → three lines. Commas inside parentheses stay. */
function splitList(s: string): string[] {
  const parts: string[] = []
  let depth = 0
  let cur = ''
  for (const ch of s) {
    if (ch === '(') depth++
    if (ch === ')') depth = Math.max(0, depth - 1)
    if ((ch === ',' || ch === '،' || ch === ';') && depth === 0) {
      parts.push(cur)
      cur = ''
    } else cur += ch
  }
  parts.push(cur)
  return parts.map((p) => p.trim().replace(/^ו(?=\d)/, '')).filter(Boolean)
}

/** A unit with no number is an amount of one in captions: "כוס קמח", "קורט מלח", "a pinch of salt". */
const LOOSE_UNIT_RE = /^(כוס|כף|כפית|קורט|קמצוץ|חופן|צרור|שן|פחית|קופסה|חבילה|שקית|קצת|מעט|a pinch of|a handful of|a cup of|pinch of)\s+(.+)$/i

function splitLoose(line: string): { name: string; amount?: string } {
  const s = splitIngredient(line)
  if (s.amount) return s
  const m = s.name.match(LOOSE_UNIT_RE)
  return m ? { amount: m[1], name: m[2] } : s
}

function splitSentences(s: string): string[] {
  return s.split(/(?<=[.!?])\s+(?=\S)/).map((x) => x.trim()).filter(Boolean)
}

function isSubheading(line: string): boolean {
  return /[:：]$/.test(line) && line.length <= 30 && !/^\d/.test(line)
}

/** Starts with an amount ("2 כוסות", "½", "חצי") or ends with one ("קמח - 2 כוסות"). */
function isIngredientLine(line: string): boolean {
  if (line.length > 80) return false
  const s = splitIngredient(line)
  if (s.amount && !looksLikeStep(s.name)) return true
  return /[-–:]\s*\d+(?:[.,/]\d+)?\s*(?:כוסות|כוס|כפות|כף|כפיות|כפית|גרם|ג׳|מ"ל|ליטר|יחידות|cups?|tbsp|tsp|g|ml)?$/.test(line)
}

/** Imperative cooking verbs (Hebrew plural/feminine/infinitive, English) at the start. */
function looksLikeStep(s: string): boolean {
  return /^(?:ל?(?:מערבבים|מוסיפים|מחממים|אופים|מבשלים|שמים|יוצקים|מטגנים|חותכים|קוצצים|מקציפים|מניחים|מגישים|מכינים|מעבירים|משמנים|מפזרים|מסדרים|מקררים|טוחנים|מרתיחים|מנמיכים|מכסים|מוציאים|לשים|מגררים|מקלפים)|(?:ערבבו|הוסיפו|חממו|אפו|בשלו|שימו|יצקו|טגנו|חתכו|קצצו|הקציפו|הניחו|הגישו|הכינו|העבירו|שמנו|פזרו|סדרו|קררו|טחנו|הרתיחו|כסו|הוציאו|לושו|גררו|קלפו)|(?:mix|add|heat|bake|cook|put|pour|fry|cut|chop|whisk|place|serve|preheat|stir|combine|bring|transfer|let|remove|season|simmer|boil|knead|spread|cover)\b)/i.test(
    s.trim(),
  )
}
