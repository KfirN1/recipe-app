// Supermarket departments for the shopping list, from a small Hebrew/English word list.
// No AI: the first word of the item that we know decides ("רסק עגבניות" → canned, by "רסק").
// Pure: tested in aisles.test.ts.

export interface Aisle {
  key: string
  title: string
  emoji: string
  /** word stems: a word in the item matches when it starts with one of these */
  words: string[]
}

export const AISLES: Aisle[] = [
  {
    key: 'produce',
    title: 'ירקות ופירות',
    emoji: '🥬',
    words: [
      'ירק', 'עגבני', 'מלפפו', 'בצל', 'שום', 'גזר', 'תפוח', 'תפו"א', 'בטטה', 'בטטות', 'פלפל', 'חציל', 'קישוא', 'דלעת',
      'כרוב', 'חסה', 'ברוקולי', 'כרובית', 'תרד', 'סלרי', 'פטרוזיליה', 'כוסברה', 'שמיר', 'נענע', 'בזיליקום', 'עירית',
      'לימון', 'ליים', 'תפוז', 'בננ', 'ענב', 'אבוקדו', 'פטריות', 'פטריה', 'פטרייה', 'תות', 'אוכמני', 'מנגו', 'אננס',
      'אגס', 'אפרסק', 'שזיף', 'רימון', 'קלמנטינ', 'אבטיח', 'מלון', 'קיווי', 'ג׳ינג׳ר', "ג'ינג'ר", 'זנגביל', 'סלק',
      'צנון', 'צנונית', 'שעועית ירוקה', 'אפונה טריה', 'תירס טרי', 'כרישה', 'שאלוט', 'צ׳ילי', "צ'ילי", 'חלפיניו',
      'עשבי', 'רוקט', 'ארוגולה', 'נבטים', 'קולרבי', 'ארטישוק', 'אספרגוס', 'תמר',
      'tomato', 'onion', 'garlic', 'carrot', 'potato', 'pepper', 'lettuce', 'lemon', 'lime', 'apple', 'banana',
      'avocado', 'mushroom', 'parsley', 'cilantro', 'basil', 'spinach', 'cucumber', 'zucchini', 'ginger', 'herbs',
    ],
  },
  {
    key: 'dairy',
    title: 'חלב, ביצים וגבינות',
    emoji: '🥛',
    words: [
      'חלב', 'ביצ', 'גבינ', 'גבנ', 'יוגורט', 'שמנת', 'חמאה', 'קוטג', 'לבנה', 'לבן', 'מוצרלה', 'פרמזן', 'פטה', 'ריקוטה',
      'מסקרפונה', 'צהובה', 'בולגרית', 'צפתית', 'שמנת מתוקה', 'מעדן', 'אשל', 'גיל', 'חלבון', 'חלמון',
      'milk', 'egg', 'cheese', 'butter', 'cream', 'yogurt', 'mozzarella', 'parmesan',
    ],
  },
  {
    key: 'meat',
    title: 'בשר, עוף ודגים',
    emoji: '🍗',
    words: [
      'בשר', 'עוף', 'חזה', 'שוקיים', 'כנפיים', 'פרגית', 'פרגיות', 'הודו', 'שניצל', 'קציצ', 'נקניק', 'סלמון', 'דג', 'טונה טרי',
      'בקר', 'כבש', 'טלה', 'אנטריקוט', 'סטייק', 'צלעות', 'כבד', 'פילה', 'המבורגר', 'קבב', 'שרימפס', 'אמנון', 'לברק',
      'chicken', 'beef', 'meat', 'fish', 'salmon', 'turkey', 'pork', 'shrimp', 'steak',
    ],
  },
  {
    key: 'bakery',
    title: 'לחם ומאפים',
    emoji: '🍞',
    words: ['לחם', 'פיתה', 'פיתות', 'לחמני', 'חלה', 'חלות', 'באגט', 'טורטיי', 'לאפה', 'בייגל', 'קרואסון', 'פרנה', 'bread', 'pita', 'tortilla', 'bun'],
  },
  {
    key: 'pantry',
    title: 'יבשים ושימורים',
    emoji: '🥫',
    words: [
      'קמח', 'סוכר', 'אורז', 'פסטה', 'ספגטי', 'פנה', 'פתיתים', 'קוסקוס', 'בורגול', 'קינואה', 'עדשים', 'חומוס', 'שעועית',
      'אפונה', 'גרגירי', 'שיבולת', 'קורנפלקס', 'גרנולה', 'פירורי', 'פירורים', 'אבקת', 'שמרים', 'סודה', 'קקאו', 'שוקולד',
      'וניל', 'דבש', 'סילאן', 'ריבה', 'חמאת בוטנים', 'טחינה', 'רסק', 'שימור', 'קופסת', 'פחית', 'רוטב', 'קטשופ', 'מיונז',
      'חרדל', 'סויה', 'חומץ', 'אגוז', 'שקדים', 'בוטנים', 'קשיו', 'צימוקים', 'פיסטוק', 'שומשום', 'צנובר', 'קוקוס',
      'ביסקוויט', 'עוגיות', 'קרקר', 'במבה', 'ביסלי', 'חטיף', 'נודלס', 'אטריות', 'קורנפלור', 'עמילן', 'ג׳לטין', "ג'לטין",
      'טונה', 'תירס', 'זיתים', 'זית ', 'מלפפונים חמוצים', 'חמוצים',
      'flour', 'sugar', 'rice', 'pasta', 'spaghetti', 'beans', 'lentils', 'oats', 'chocolate', 'honey', 'sauce',
      'ketchup', 'mayo', 'mustard', 'vinegar', 'nuts', 'almonds', 'yeast', 'baking',
    ],
  },
  {
    key: 'spices',
    title: 'תבלינים ושמנים',
    emoji: '🧂',
    words: [
      'מלח', 'פלפל שחור', 'פפריקה', 'כמון', 'כורכום', 'קינמון', 'אורגנו', 'טימין', 'רוזמרין', 'זעתר', 'בהרט', 'הל',
      'ציפורן', 'אגוז מוסקט', 'תבלין', 'תבלינים', 'עלי דפנה', 'שמן', 'ספריי שמן', 'אבקת מרק', 'מרק עוף', 'צ׳ילי גרוס',
      'salt', 'paprika', 'cumin', 'cinnamon', 'oregano', 'oil', 'spice',
    ],
  },
  {
    key: 'frozen',
    title: 'קפואים',
    emoji: '🧊',
    words: ['קפוא', 'קפואה', 'קפואים', 'קפואות', 'בצק עלים', 'בצק פילו', 'גלידה', 'frozen', 'ice cream'],
  },
  {
    key: 'drinks',
    title: 'משקאות',
    emoji: '🥤',
    words: ['מים', 'מיץ', 'סודה', 'קולה', 'בירה', 'יין', 'קפה', 'תה', 'שתיה', 'שתייה', 'משקה', 'water', 'juice', 'wine', 'beer', 'coffee', 'tea'],
  },
  {
    key: 'home',
    title: 'ניקיון ובית',
    emoji: '🧻',
    words: [
      'נייר', 'מגבונים', 'סבון', 'שמפו', 'מרכך', 'אקונומיקה', 'סקוטש', 'שקיות זבל', 'נוזל כלים', 'אבקת כביסה', 'משחת שיניים',
      'מברשת', 'טישו', 'חיתול', 'חיתולים', 'נייר כסף', 'נייר אפייה', 'ניילון', 'סוללות', 'מטהר',
      'soap', 'shampoo', 'paper', 'tissue', 'detergent',
    ],
  },
]

export const OTHER_AISLE: Aisle = { key: 'other', title: 'שונות', emoji: '🛒', words: [] }

const ORDER = new Map([...AISLES, OTHER_AISLE].map((a, i) => [a.key, i]))
export const aisleOrder = (key: string) => ORDER.get(key) ?? AISLES.length

/** Phrases first (longest wins), then each word in order: Hebrew puts the main noun first. */
const PHRASES = AISLES.flatMap((a) => a.words.filter((w) => w.trim().includes(' ')).map((w) => [w.trim(), a] as const)).sort(
  (x, y) => y[0].length - x[0].length,
)
const STEMS = AISLES.flatMap((a) => a.words.filter((w) => !w.trim().includes(' ')).map((w) => [w, a] as const))

/** Removes the amount and units at the start ("2 כוסות קמח" → "קמח"). */
function itemName(text: string): string {
  return text
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/^[\d.,/½¼¾⅓⅔\s–-]+/, '')
    .replace(/^(?:כוסות|כוס|כפות|כף|כפיות|כפית|גרם|גר['׳]?|ג['׳]|ק"ג|ק״ג|קילו|מ"ל|מ״ל|מל|ליטר|יחידות|חבילות|חבילה|שקית|קופסאות|קופסה|פחיות|צרור|חצי|רבע)\s+/, '')
    .trim()
}

export function aisleOf(text: string): Aisle {
  const name = ` ${itemName(text)} `
  for (const [phrase, aisle] of PHRASES) if (name.includes(` ${phrase}`)) return aisle
  // Hebrew prefixes ו/ה are rare in a list; strip a leading ו only.
  const words = name.trim().split(/\s+/).map((w) => w.replace(/^ו(?=\S{3,})/, ''))
  for (const word of words) {
    for (const [stem, aisle] of STEMS) if (word === stem || (stem.length >= 3 && word.startsWith(stem))) return aisle
  }
  return OTHER_AISLE
}
