// Pure HTML / JSON-LD / oEmbed parsing for the import function.
// No Deno APIs and no DOM: it runs in the Edge runtime and in vitest.

import { parseRecipeText, type ParsedText } from './text.ts'

/** Mirrors RecipeDraft in recipe-app/src/lib/types.ts, minus image_path (set after the copy). */
export interface ParsedDraft {
  title: string
  source_type: 'website' | 'tiktok' | 'instagram'
  source_url: string
  description?: string | null
  ingredients?: { name: string; amount?: string }[]
  steps?: string[]
  servings?: number | null
  prep_minutes?: number | null
  cook_minutes?: number | null
  tags?: string[]
  /** absolute http(s) URL of the remote image, to copy into storage */
  image_url?: string | null
  /** structured = JSON-LD; rules = found in a caption/description; none = no recipe found */
  parsed_by?: 'structured' | 'rules' | 'none'
}

/** Copies what the text parser found onto a draft. Returns whether it found a recipe. */
export function applyParsedText(draft: ParsedDraft, t: ParsedText): boolean {
  if (t.tags.length && !draft.tags?.length) draft.tags = t.tags
  if (!t.found) return false
  draft.ingredients = t.ingredients
  draft.steps = t.steps
  draft.servings ??= t.servings
  draft.prep_minutes ??= t.prep_minutes
  draft.cook_minutes ??= t.cook_minutes
  return true
}

type Json = unknown
type Obj = Record<string, Json>

const isObj = (v: Json): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const asArray = (v: Json): Json[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v])

// ───────────── text helpers ─────────────

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…',
  rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', frac12: '½', frac14: '¼', frac34: '¾', deg: '°', times: '×',
  laquo: '«', raquo: '»', middot: '·', bull: '•', shy: '',
}

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : m
    }
    return NAMED_ENTITIES[e.toLowerCase()] ?? m
  })
}

/** Strips tags, decodes entities, collapses whitespace. */
export function cleanText(s: Json, max = 5000): string {
  if (typeof s !== 'string' && typeof s !== 'number') return ''
  const text = decodeEntities(
    String(s)
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<[^>]*>/g, ' '),
  )
    .replace(/\s+/g, ' ')
    .trim()
  return text.length > max ? text.slice(0, max - 1).trimEnd() + '…' : text
}

/** Like cleanText but keeps line breaks (for splitting instructions). */
function cleanLines(s: string): string[] {
  return decodeEntities(
    s
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|li|div|h\d)>/gi, '\n')
      .replace(/<[^>]*>/g, ' '),
  )
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
}

// ───────────── durations, yield ─────────────

/** ISO-8601 duration (PT1H30M, P0DT0H45M, PT0.5H) → whole minutes. Also accepts a bare number of minutes. */
export function isoDurationToMinutes(v: Json): number | null {
  if (typeof v === 'number') return clampInt(v, 0, 10000)
  if (typeof v !== 'string') return null
  const s = v.trim().toUpperCase()
  if (/^\d+$/.test(s)) return clampInt(Number(s), 0, 10000)
  const m = s.match(/^P(?:(\d+(?:[.,]\d+)?)W)?(?:(\d+(?:[.,]\d+)?)D)?(?:T(?:(\d+(?:[.,]\d+)?)H)?(?:(\d+(?:[.,]\d+)?)M)?(?:(\d+(?:[.,]\d+)?)S)?)?$/)
  if (!m || s === 'P' || s.endsWith('T')) return null
  const n = (x?: string) => (x ? Number(x.replace(',', '.')) : 0)
  const minutes = n(m[1]) * 7 * 24 * 60 + n(m[2]) * 24 * 60 + n(m[3]) * 60 + n(m[4]) + n(m[5]) / 60
  return clampInt(minutes, 0, 10000)
}

function clampInt(n: number, min: number, max: number): number | null {
  if (!Number.isFinite(n)) return null
  const r = Math.round(n)
  return r < min || r > max ? null : r
}

/** recipeYield: 4, "4", "4 servings", "4-6 מנות", ["4", "4 servings"] → first integer. */
export function parseYield(v: Json): number | null {
  for (const item of asArray(v)) {
    if (typeof item === 'number') return clampInt(item, 1, 1000)
    if (typeof item === 'string') {
      const m = item.match(/\d+/)
      if (m) return clampInt(Number(m[0]), 1, 1000)
    }
  }
  return null
}

// ───────────── ingredients ─────────────

const UNITS = [
  // Hebrew
  'כוסות', 'כוס', 'כפות', 'כף', 'כפיות', 'כפית', 'גרמים', 'גרם', 'גר׳', "גר'", 'גר', 'ג׳', "ג'", 'ק"ג', 'ק״ג', 'קג',
  'קילו', 'מ"ל', 'מ״ל', 'מל', 'מיליליטר', 'ליטרים', 'ליטר', 'יחידות',
  'יחידה', 'חבילות', 'חבילה', 'שקיות', 'שקית', 'קופסאות', 'קופסה', 'פחית', 'פחיות', 'שיניים', 'שן', 'קורט', 'צרור',
  'אגודה', 'פרוסות', 'פרוסה', 'מקלות', 'מקל',
  // English
  'cups', 'cup', 'tablespoons', 'tablespoon', 'tbsp', 'tbs', 'teaspoons', 'teaspoon', 'tsp', 'grams', 'gram', 'g',
  'kilograms', 'kg', 'ml', 'milliliters', 'l', 'liters', 'litres', 'oz', 'ounces', 'ounce', 'lb', 'lbs', 'pounds',
  'pound', 'pinch', 'cloves', 'clove', 'cans', 'can', 'packages', 'package', 'sticks', 'stick', 'slices', 'slice',
]
const QTY = String.raw`(?:(?:\d+(?:[.,]\d+)?(?:\s*[-–]\s*\d+(?:[.,]\d+)?)?(?:\s+\d+\/\d+)?|\d+\/\d+|[½¼¾⅓⅔⅛]|\d+\s*[½¼¾⅓⅔⅛])(?:\s+ו(?:חצי|רבע))?|חצי|רבע|שליש)`
const UNIT_RE = UNITS.map((u) => u.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')
const ING_RE = new RegExp(`^(${QTY}(?:\\s*(?:${UNIT_RE})(?=[\\s.,]|$))?)\\.?\\s+(.+)$`, 'i')

/** "2 כוסות קמח" → { amount: "2 כוסות", name: "קמח" }. Anything not starting with a quantity stays whole. */
export function splitIngredient(raw: string): { name: string; amount?: string } {
  const s = cleanText(raw, 300)
  const m = s.match(ING_RE)
  if (!m) return { name: s }
  return { amount: m[1].trim(), name: m[2].trim() }
}

// ───────────── instructions ─────────────

const stripNumbering = (s: string) => s.replace(/^(?:step\s*)?\d+[.):]\s+/i, '').replace(/^(?:שלב\s*)\d+[.):]?\s+/, '')

/** recipeInstructions as a string, string[], HowToStep[], HowToSection[] (possibly mixed). */
export function parseInstructions(v: Json): string[] {
  const out: string[] = []
  const sections = asArray(v).filter((x) => isObj(x) && typeOf(x).includes('howtosection'))
  const multiSection = sections.length > 1

  const visit = (node: Json, depth: number) => {
    if (depth > 5 || out.length >= 100) return
    if (typeof node === 'string') {
      for (const line of cleanLines(node)) out.push(stripNumbering(line))
      return
    }
    if (Array.isArray(node)) {
      for (const n of node) visit(n, depth + 1)
      return
    }
    if (!isObj(node)) return
    const types = typeOf(node)
    if (types.includes('howtosection') || (node.itemListElement !== undefined && !node.text)) {
      const name = cleanText(node.name, 200)
      if (multiSection && name) out.push(name.endsWith(':') ? name : `${name}:`)
      visit(node.itemListElement, depth + 1)
      return
    }
    const text = cleanText(node.text ?? node.name ?? node.description, 2000)
    if (text) out.push(stripNumbering(text))
  }
  visit(v, 0)
  return out.filter(Boolean).slice(0, 100)
}

// ───────────── images ─────────────

/** image as a string, an array, an ImageObject or an array of ImageObjects → absolute URL. */
export function pickImage(v: Json, base: string): string | null {
  for (const item of asArray(v)) {
    const raw = typeof item === 'string' ? item : isObj(item) ? (item.url ?? item.contentUrl ?? item['@id']) : null
    if (typeof raw === 'string' && raw.trim()) {
      const abs = absoluteUrl(decodeEntities(raw.trim()), base)
      if (abs) return abs
    }
  }
  return null
}

function absoluteUrl(raw: string, base: string): string | null {
  try {
    const u = new URL(raw, base)
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null
  } catch {
    return null
  }
}

// ───────────── JSON-LD ─────────────

function typeOf(o: Obj): string[] {
  return asArray(o['@type']).filter((t): t is string => typeof t === 'string').map((t) => t.toLowerCase().replace(/^.*[/#]/, ''))
}

/** All <script type="application/ld+json"> blocks, parsed. Broken blocks are skipped. */
export function extractJsonLd(html: string): Json[] {
  const out: Json[] = []
  const re = /<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi
  for (const m of html.matchAll(re)) {
    const body = m[1].replace(/^\s*<!--|-->\s*$/g, '').replace(/^\s*\/\/\s*<!\[CDATA\[|\/\/\s*\]\]>\s*$/g, '').trim()
    if (!body) continue
    try {
      out.push(JSON.parse(body))
    } catch {
      // Some sites put raw newlines inside strings; try once more with them escaped.
      try {
        out.push(JSON.parse(body.replace(/[\r\n\t]+/g, ' ')))
      } catch {
        /* skip */
      }
    }
  }
  return out
}

/** Depth-first search for an object whose @type includes Recipe (in @graph, arrays, mainEntity…). */
export function findRecipe(node: Json, depth = 0): Obj | null {
  if (depth > 6) return null
  if (Array.isArray(node)) {
    for (const n of node) {
      const r = findRecipe(n, depth + 1)
      if (r) return r
    }
    return null
  }
  if (!isObj(node)) return null
  if (typeOf(node).includes('recipe')) return node
  for (const key of ['@graph', 'mainEntity', 'mainEntityOfPage', 'itemListElement', 'item']) {
    if (node[key] !== undefined) {
      const r = findRecipe(node[key], depth + 1)
      if (r) return r
    }
  }
  return null
}

function parseKeywords(v: Json): string[] {
  const parts = asArray(v).flatMap((k) => (typeof k === 'string' ? k.split(',') : []))
  const seen = new Set<string>()
  for (const p of parts) {
    const t = cleanText(p, 40)
    if (t && t.length <= 30) seen.add(t)
    if (seen.size >= 8) break
  }
  return [...seen]
}

// ───────────── meta tags ─────────────

/** <meta property|name="…" content="…"> → map (first value wins, keys lower-cased). */
export function extractMeta(html: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const m of html.matchAll(/<meta\b([^>]*)>/gi)) {
    const attrs = parseAttrs(m[1])
    const key = (attrs.property ?? attrs.name ?? attrs.itemprop)?.toLowerCase()
    const content = attrs.content
    if (key && content !== undefined && !(key in out)) out[key] = decodeEntities(content)
  }
  return out
}

function parseAttrs(s: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const m of s.matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g)) {
    out[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? ''
  }
  return out
}

function htmlTitle(html: string): string {
  const m = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)
  return m ? cleanText(m[1], 200) : ''
}

// ───────────── entry points ─────────────

/** Recipe page HTML → draft. JSON-LD Recipe first, then og:/twitter:/<title> fallbacks. */
export function parseRecipeHtml(html: string, pageUrl: string, sourceType: ParsedDraft['source_type'] = 'website'): ParsedDraft {
  const meta = extractMeta(html)
  const ogTitle = cleanText(meta['og:title'] ?? meta['twitter:title'] ?? '', 200)
  const ogDescription = cleanText(meta['og:description'] ?? meta['description'] ?? meta['twitter:description'] ?? '', 5000)
  const ogImage = pickImage(meta['og:image:secure_url'] ?? meta['og:image'] ?? meta['twitter:image'] ?? meta['twitter:image:src'], pageUrl)

  let recipe: Obj | null = null
  for (const block of extractJsonLd(html)) {
    recipe = findRecipe(block)
    if (recipe) break
  }

  const draft: ParsedDraft = {
    title: '',
    source_type: sourceType,
    source_url: pageUrl,
  }

  if (recipe) {
    draft.title = cleanText(recipe.name ?? recipe.headline, 200)
    draft.description = cleanText(recipe.description, 5000) || null
    const ingredients = asArray(recipe.recipeIngredient ?? recipe.ingredients)
      .filter((i): i is string => typeof i === 'string')
      .map(splitIngredient)
      .filter((i) => i.name)
      .slice(0, 100)
    if (ingredients.length) draft.ingredients = ingredients
    const steps = parseInstructions(recipe.recipeInstructions)
    if (steps.length) draft.steps = steps
    draft.servings = parseYield(recipe.recipeYield)
    const prep = isoDurationToMinutes(recipe.prepTime)
    let cook = isoDurationToMinutes(recipe.cookTime)
    const total = isoDurationToMinutes(recipe.totalTime)
    if (cook === null && total !== null) cook = prep !== null ? Math.max(0, total - prep) || null : total
    draft.prep_minutes = prep
    draft.cook_minutes = cook
    const tags = parseKeywords(recipe.keywords)
    if (tags.length) draft.tags = tags
    draft.image_url = pickImage(recipe.image, pageUrl) ?? pickImage(recipe.thumbnailUrl, pageUrl) ?? ogImage
    draft.parsed_by = 'structured'
  } else {
    draft.image_url = ogImage
    const rawDescription = meta['og:description'] ?? meta['description'] ?? meta['twitter:description'] ?? ''
    const caption = sourceType === 'instagram' ? instagramCaption(rawDescription) : rawDescription
    const t = parseRecipeText(caption)
    if (applyParsedText(draft, t)) {
      draft.parsed_by = 'rules'
      draft.description = t.intro && t.intro !== t.title ? t.intro : null
      if (sourceType === 'instagram' && t.title) draft.title = shortTitle(t.title)
    } else {
      draft.parsed_by = 'none'
      draft.description = sourceType === 'instagram' ? cleanText(caption, 5000) || null : ogDescription || null
    }
  }

  if (!draft.title) draft.title = (sourceType === 'instagram' ? instagramTitle(ogTitle) : ogTitle) || htmlTitle(html)
  if (!draft.description && ogDescription && sourceType !== 'instagram') draft.description = ogDescription
  if (!draft.title) draft.title = fallbackTitle(pageUrl)
  return draft
}

export interface TikTokOEmbed {
  title?: string
  author_name?: string
  author_unique_id?: string
  thumbnail_url?: string
}

/** TikTok oEmbed JSON → draft. The caption becomes title (first line, no hashtags) and description. */
export function parseTikTokOEmbed(data: TikTokOEmbed, videoUrl: string): ParsedDraft {
  const caption = typeof data.title === 'string' ? decodeEntities(data.title).trim() : ''
  const author = cleanText(data.author_unique_id || data.author_name || '', 100)
  const firstLine =
    caption
      .split(/\r?\n/)
      .map((l) => l.replace(/#[^\s#]+/g, '').replace(/\s+/g, ' ').trim())
      .find(Boolean) ?? ''
  const t = parseRecipeText(caption)
  let title = shortTitle(t.found && t.title ? t.title : firstLine)
  if (!title) title = author ? `מתכון מטיקטוק של @${author}` : 'מתכון מטיקטוק'
  const image = typeof data.thumbnail_url === 'string' ? absoluteUrl(data.thumbnail_url, videoUrl) : null
  const draft: ParsedDraft = { title, source_type: 'tiktok', source_url: videoUrl, image_url: image }
  const found = applyParsedText(draft, t)
  draft.parsed_by = found ? 'rules' : 'none'
  // With a parsed recipe, the description keeps only the "story" part of the caption.
  const body = found ? t.intro : caption
  const description = [body, author ? `מאת @${author} בטיקטוק` : ''].filter(Boolean).join('\n\n').slice(0, 5000)
  draft.description = description || null
  return draft
}

/** At most 80 characters, cut at a word boundary. */
export function shortTitle(s: string): string {
  const title = s.trim()
  if (title.length <= 80) return title
  const cut = title.slice(0, 80)
  return (cut.lastIndexOf(' ') > 40 ? cut.slice(0, cut.lastIndexOf(' ')) : cut).trimEnd() + '…'
}

/** og:description on Instagram: '1,234 likes, 56 comments - user on December 1, 2026: "caption"'. */
export function instagramCaption(raw: string): string {
  const m = raw.match(/^[\d.,KMkm\s]+(?:likes?|לייקים)[^:]*?:\s*([\s\S]*)$/)
  if (!m) return /^[\d.,KMkm\s]+(?:likes?|לייקים)/.test(raw) ? '' : raw
  return m[1].replace(/^["“]/, '').replace(/["”]\.?\s*$/, '').trim()
}

/** og:title on Instagram: 'Chef Noa on Instagram: "caption"' → the caption's first line. */
function instagramTitle(ogTitle: string): string {
  const m = ogTitle.match(/on Instagram:\s*["“]([\s\S]+?)["”]?\s*$/i)
  if (!m) return ogTitle
  return shortTitle(m[1].split(/\n/)[0].replace(/#[^\s#]+/g, '').replace(/\s+/g, ' ').trim()) || ogTitle
}

export function fallbackTitle(pageUrl: string): string {
  try {
    return `מתכון מ-${new URL(pageUrl).hostname.replace(/^www\./, '')}`
  } catch {
    return 'מתכון חדש'
  }
}
