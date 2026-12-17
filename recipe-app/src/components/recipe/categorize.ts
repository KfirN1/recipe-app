// Suggests categories from a recipe's ingredients and title: חלבי / בשרי / פרווה / טבעוני from the
// ingredients, and the kind of dish (קינוחים, מרקים…) from the title. Pure, Hebrew and English.
// Word lists, not AI: it covers the usual cases, and the user can always change the result.
import type { Ingredient } from '../../lib/types'

export const KASHRUT = ['חלבי', 'בשרי', 'פרווה', 'טבעוני'] as const

export interface CategorySuggestion {
  /** categories to suggest, kashrut first */
  categories: string[]
  /** why, for the "זיהינו אוטומטית" note: category → the ingredient names that decided it */
  reasons: Record<string, string[]>
  /** both meat and dairy ingredients: no kashrut category is suggested */
  conflict: { dairy: string[]; meat: string[] } | null
}

// Stems match at the start of a word (after ו/ה/ב/ל/מ/ש/כ), so "גבינ" catches גבינה / גבינת / גבינות.
// Words in EXACT must end there: "חלב" but not "חלבון" (egg white).
const DAIRY = [
  'חלב', 'גבינ', 'שמנת', 'חמאה', 'חמאת', 'יוגורט', 'לבנה', 'לבניה', 'קוטג', 'ריקוטה', 'מוצרלה',
  'פרמזן', 'פרמג', 'פטה', 'צפתית', 'בולגרית', 'מסקרפונה', 'קשקבל', 'קשקבאל', 'גאודה', 'צדר', 'עמק', 'אמנטל',
  'ברי', 'קממבר', 'גורגונזולה', 'רוקפור', 'חלומי', 'מנצגו', 'אשל', 'שוקולד חלב', 'שוקולד לבן', 'גלידה', 'רויון',
  'milk', 'cheese', 'butter', 'cream', 'yogurt', 'yoghurt', 'parmesan', 'mozzarella', 'ricotta', 'cheddar',
  'feta', 'mascarpone', 'buttermilk', 'ghee',
]
const MEAT = [
  'בשר', 'עוף', 'עופות', 'הודו', 'שניצל', 'כבד', 'נקניק', 'סלמי', 'פסטרמה', 'אנטריקוט', 'סינטה', 'פילה בקר',
  'צלע', 'כרעיים', 'כרעי', 'שוקיים', 'שוק עוף', 'פרגית', 'פרגיות', 'כנפיים', 'כנפי', 'אסאדו', 'צוואר', 'בקר',
  'טלה', 'כבש', 'עגל', 'קבב', 'המבורגר', 'קציצות בשר', 'אווז', 'ברווז', 'שומן אווז', 'ציר עוף', 'מרק עוף',
  'חזה עוף', 'חזה הודו', 'ירכיים', 'ספריבס', 'שפונדרה', 'כתף', 'אוסובוקו', 'מוח', 'לשון', 'פטה כבד',
  'chicken', 'beef', 'meat', 'turkey', 'lamb', 'veal', 'steak', 'sausage', 'salami', 'pastrami', 'mince',
]
/** Animal products that are פרווה but not טבעוני. */
const NOT_VEGAN = [
  'ביצ', 'חלבון', 'חלמון', 'דג', 'דגים', 'סלמון', 'טונה', 'אמנון', 'לברק', 'דניס', 'בקלה', 'מושט', 'הרינג',
  'סרדינ', 'אנשובי', 'פורל', 'מקרל', 'נסיכת הנילוס', 'בורי', 'שרימפס', 'דבש', 'גלטין', 'זלטין', 'מיונז',
  'egg', 'fish', 'salmon', 'tuna', 'anchov', 'honey', 'gelatin', 'mayo',
]
/** Words that make a dairy or meat word plant-based: "חלב קוקוס", "שמנת צמחית", "בשר צמחי". */
const PLANT = /צמחי|טבעונ|סויה|קוקוס|שקדים|שקד|שיבולת|אורז|בוטנים|פרווה|בטעם|מרגרינה|vegan|plant|soy|coconut|almond|oat|peanut|cocoa butter|חמאת קקאו/i
/** Whole words only (they are prefixes of other words). */
const EXACT = new Set(['חלב', 'כבש', 'עגל', 'כתף', 'מוח', 'לשון', 'ברי', 'עמק', 'אשל', 'צלע', 'דג', 'בקר', 'פטה'])

const DISH: [string, RegExp][] = [
  ['קינוחים', /עוג[הת]|עוגיות|עוגיה|מוס(?!\p{L})|טירמיסו|בראוניז|פודינג|גלידה|קרם ברולה|טארט|מלבי|סופגני|קאפקייק|מקרון|פבלובה|קינוח|cake|cookie|brownie|dessert|pudding/iu],
  ['מאפים', /לחם|חלה|חלות|פית(?:ה|ות)|בורקס|מאפה|מאפים|פוקאצ׳?ה|פוקצ׳?ה|באגט|לחמני|קרואסון|פיצה|בייגל|bread|focaccia|bagel|pizza/iu],
  ['מרקים', /מרק|soup/iu],
  ['סלטים', /סלט|salad/iu],
  ['ארוחת בוקר', /שקשוקה|חביתה|פנקייק|פנקייקים|גרנולה|ארוחת בוקר|טוסט|קרפ|וופל|pancake|omelet|granola|breakfast|waffle/iu],
  ['משקאות', /שייק|סמוטי|לימונדה|קוקטייל|משקה|(?:^|\s)תה(?!\p{L})|קפה|smoothie|shake|lemonade|cocktail|drink/iu],
]

const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/[\u0591-\u05C7]/g, '') // niqqud and cantillation
    .replace(/[׳'"״`]/g, '')
    .replace(/[ךםןףץ]/g, (c) => ({ ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' })[c] ?? c) // final letters
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

/** Hebrew prefixes (ו, ה, ב, ל, מ, ש, כ, and pairs like "וה") in front of a word. */
const PREFIX = '(?:^|\\s)(?:[והבלמשכ]{0,2})'

function matcher(words: string[]): RegExp {
  const parts = words.map((w) => {
    const n = normalize(w).replace(/\s+/g, '\\s+')
    return EXACT.has(w) ? `${n}(?![\\p{L}])` : n
  })
  return new RegExp(`${PREFIX}(?:${parts.join('|')})`, 'iu')
}

const DAIRY_RE = matcher(DAIRY)
const MEAT_RE = matcher(MEAT)
const NOT_VEGAN_RE = matcher(NOT_VEGAN)

export function suggestCategories(r: { title?: string; ingredients: Ingredient[] }): CategorySuggestion {
  const dairy: string[] = []
  const meat: string[] = []
  const animal: string[] = []
  const names = r.ingredients.map((i) => i.name.trim()).filter(Boolean)
  for (const name of names) {
    const n = normalize(name)
    const plant = PLANT.test(name) || PLANT.test(n)
    // Meat first: "פטה כבד" is liver pâté, not feta.
    if (!plant && MEAT_RE.test(n)) meat.push(name)
    else if (!plant && DAIRY_RE.test(n)) dairy.push(name)
    else if (NOT_VEGAN_RE.test(n)) animal.push(name)
  }

  const categories: string[] = []
  const reasons: Record<string, string[]> = {}
  let conflict: CategorySuggestion['conflict'] = null
  if (dairy.length && meat.length) conflict = { dairy, meat }
  else if (dairy.length) {
    categories.push('חלבי')
    reasons['חלבי'] = dairy
  } else if (meat.length) {
    categories.push('בשרי')
    reasons['בשרי'] = meat
  } else if (names.length) {
    categories.push('פרווה')
    reasons['פרווה'] = []
    if (!animal.length) {
      categories.push('טבעוני')
      reasons['טבעוני'] = []
    }
  }

  // DISH patterns are written with final letters, so only drop niqqud here.
  const title = (r.title ?? '').toLowerCase().replace(/[\u0591-\u05C7]/g, '').trim()
  if (title) for (const [cat, re] of DISH) if (re.test(title)) categories.push(cat)
  return { categories, reasons, conflict }
}

/** Hebrew sentence for the note under the categories: "בגלל: שמנת מתוקה, גבינת פרמזן". */
export function reasonText(s: CategorySuggestion): string | null {
  if (s.conflict) return `יש במתכון גם מוצרי חלב (${s.conflict.dairy.slice(0, 2).join(', ')}) וגם בשר (${s.conflict.meat.slice(0, 2).join(', ')})`
  const k = s.categories.find((c) => (KASHRUT as readonly string[]).includes(c))
  if (!k) return null
  const why = s.reasons[k] ?? []
  if (k === 'פרווה') return 'אין במרכיבים חלב או בשר'
  if (k === 'טבעוני') return 'אין במרכיבים מוצרים מן החי'
  return `בגלל: ${why.slice(0, 3).join(', ')}${why.length > 3 ? '…' : ''}`
}

/**
 * Applies a new suggestion to the categories the user has. Suggestions are added and removed
 * only while the user has not chosen in that group themself: a group (kashrut / kind of dish)
 * is "auto" when every category of it the recipe has was added automatically.
 */
export function applySuggestion(
  current: string[],
  auto: string[],
  suggestion: string[],
  dismissed: string[] = [],
): { categories: string[]; auto: string[] } {
  const isK = (c: string) => (KASHRUT as readonly string[]).includes(c)
  const isDish = (c: string) => !isK(c) // kind of dish, and any category of the user's own
  let next = [...current]
  let nextAuto = auto.filter((c) => current.includes(c))
  for (const inGroup of [isK, isDish]) {
    const mine = next.filter(inGroup)
    if (!mine.every((c) => nextAuto.includes(c))) continue // the user chose in this group
    const want = suggestion.filter((c) => inGroup(c) && !dismissed.includes(c))
    next = [...next.filter((c) => !inGroup(c)), ...want]
    nextAuto = [...nextAuto.filter((c) => !inGroup(c)), ...want]
  }
  // Kashrut first, then the rest in the order of CATEGORIES-like suggestion, then custom ones.
  next = [...new Set(next)]
  next.sort((a, b) => Number(!isK(a)) - Number(!isK(b)))
  return { categories: next, auto: [...new Set(nextAuto)] }
}
