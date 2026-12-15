import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  decodeEntities,
  extractJsonLd,
  findRecipe,
  isoDurationToMinutes,
  parseInstructions,
  parseRecipeHtml,
  instagramCaption,
  parseTikTokOEmbed,
  parseYield,
  pickImage,
  splitIngredient,
} from './parse.ts'

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8')

describe('parseRecipeHtml: WordPress/Yoast @graph', () => {
  const d = parseRecipeHtml(fixture('wordpress-yoast-graph.html'), 'https://shira-bakes.co.il/chocolate-cake/')

  it('finds the Recipe inside @graph', () => {
    expect(d.title).toBe('עוגת שוקולד בחושה')
    expect(d.source_type).toBe('website')
    expect(d.source_url).toBe('https://shira-bakes.co.il/chocolate-cake/')
    expect(d.description).toBe('עוגת שוקולד עסיסית שמכינים בקערה אחת, בלי מיקסר.')
  })

  it('reads recipeIngredient with amounts', () => {
    expect(d.ingredients).toEqual([
      { amount: '2 כוסות', name: 'קמח' },
      { amount: '1 וחצי כוסות', name: 'סוכר' },
      { amount: '¾ כוס', name: 'קקאו' },
      { amount: '200 גרם', name: 'חמאה מומסת' },
      { amount: '3', name: 'ביצים' },
      { name: 'קורט מלח' },
    ])
  })

  it('reads HowToStep[] and decodes entities', () => {
    expect(d.steps).toEqual([
      'מחממים תנור ל-180 מעלות.',
      'מערבבים בקערה את כל היבשים.',
      'מוסיפים חמאה וביצים ומערבבים עד לקבלת בלילה "חלקה".',
      'אופים 40 דקות.',
    ])
  })

  it('reads yield array, durations, keywords and the first image of an array', () => {
    expect(d.servings).toBe(12)
    expect(d.prep_minutes).toBe(15)
    expect(d.cook_minutes).toBe(40)
    expect(d.tags).toEqual(['עוגה', 'שוקולד', 'קל להכנה'])
    expect(d.image_url).toBe('https://shira-bakes.co.il/wp-content/uploads/2026/03/cake-1200x1200.jpg')
  })
})

describe('parseRecipeHtml: top-level array, HowToSection[], ImageObject', () => {
  const d = parseRecipeHtml(fixture('array-sections.html'), 'https://www.bigfood.example/recipes/shakshuka')

  it('finds a Recipe whose @type is an array, inside a top-level array', () => {
    expect(d.title).toBe('Weeknight Shakshuka')
    expect(d.description).toBe('Eggs poached in a spicy tomato & pepper sauce.')
  })

  it('flattens sections and labels them when there are several', () => {
    expect(d.steps).toEqual([
      'For the sauce:',
      'Heat the oil in a large skillet.',
      'Add onion and cook until soft, about 8 minutes.',
      'Stir in tomatoes and cumin; simmer 30 minutes.',
      'To finish:',
      'Make 6 wells and crack in the eggs.',
      'Cover and cook until the whites are set.',
    ])
  })

  it('reads English amounts and leaves unquantified lines whole', () => {
    expect(d.ingredients?.[0]).toEqual({ amount: '2 tablespoons', name: 'olive oil' })
    expect(d.ingredients?.[1]).toEqual({ amount: '1', name: 'onion, diced' })
    expect(d.ingredients?.[3]).toEqual({ amount: '1/2 teaspoon', name: 'cumin' })
  })

  it('derives cook time from totalTime minus prepTime, and reads the ImageObject', () => {
    expect(d.servings).toBe(4)
    expect(d.prep_minutes).toBe(10)
    expect(d.cook_minutes).toBe(55)
    expect(d.image_url).toBe('https://static.bigfood.example/shakshuka-16x9.jpg')
    expect(d.tags).toEqual(['eggs', 'brunch', 'vegetarian'])
  })
})

describe('parseRecipeHtml: mainEntity, instructions as one string, image string', () => {
  const d = parseRecipeHtml(fixture('string-instructions.html'), 'https://savta.example/hummus')

  it('splits a numbered instruction string into steps', () => {
    expect(d.title).toBe('חומוס ביתי')
    expect(d.steps).toEqual([
      'משרים את החומוס ללילה עם הסודה.',
      'מבשלים כשעתיים עד שהגרגרים רכים מאוד.',
      'טוחנים עם הטחינה, השום והלימון.',
      'מגישים עם שמן זית.',
    ])
  })

  it('reads a numeric yield, a P0DT2H0M duration and a protocol-relative image', () => {
    expect(d.servings).toBe(6)
    expect(d.cook_minutes).toBe(120)
    expect(d.prep_minutes).toBeNull()
    expect(d.image_url).toBe('https://savta.example/img/hummus-large.jpg')
    expect(d.ingredients?.[2]).toEqual({ amount: '1 כוס', name: 'טחינה גולמית' })
    expect(d.ingredients?.[4]).toEqual({ name: 'מיץ מ-2 לימונים' })
  })
})

describe('parseRecipeHtml: fallbacks', () => {
  it('uses og: tags when there is no (valid) JSON-LD', () => {
    const d = parseRecipeHtml(fixture('og-only.html'), 'https://smallblog.example/lemon-bars')
    expect(d).toEqual({
      title: "Grandma's Lemon Bars",
      source_type: 'website',
      source_url: 'https://smallblog.example/lemon-bars',
      description: 'Tangy, buttery lemon bars.',
      image_url: 'https://cdn.smallblog.example/lemon-bars.webp',
      parsed_by: 'none',
    })
  })

  it('resolves a relative og:image and falls back to <title>', () => {
    const d = parseRecipeHtml(
      '<html><head><title>Toast &amp; Jam</title><meta property="og:image" content="/i/toast.jpg"></head></html>',
      'https://example.com/a/b',
    )
    expect(d.title).toBe('Toast & Jam')
    expect(d.image_url).toBe('https://example.com/i/toast.jpg')
  })

  it('makes up a title from the host when the page has none', () => {
    expect(parseRecipeHtml('<html></html>', 'https://www.food.example/x').title).toBe('מתכון מ-food.example')
  })

  it('reads Instagram og tags as a link-only draft', () => {
    const d = parseRecipeHtml(fixture('instagram.html'), 'https://www.instagram.com/p/ABC123/', 'instagram')
    expect(d.source_type).toBe('instagram')
    expect(d.title).toBe('פסטה ברוטב עגבניות בעשר דקות 🍝')
    expect(d.description).toBeNull()
    expect(d.parsed_by).toBe('none')
    expect(d.image_url).toBe('https://scontent.cdninstagram.com/v/t51.2885-15/123_n.jpg?stp=dst-jpg')
  })

  it('parses an Instagram caption out of og:description', () => {
    const caption =
      '2,345 likes, 61 comments - chefnoa on December 3, 2026: &quot;פסטה ברוטב עגבניות 🍝\nמצרכים:\n500 גרם פסטה\n1 פחית עגבניות\nאופן הכנה:\nמבשלים את הפסטה.\nמוסיפים את הרוטב. #פסטה&quot;. '
    const html = `<html><head><meta property="og:title" content="Chef Noa on Instagram: &quot;פסטה&quot;"><meta property="og:description" content="${caption}"></head></html>`
    const d = parseRecipeHtml(html, 'https://www.instagram.com/reel/XYZ/', 'instagram')
    expect(d.parsed_by).toBe('rules')
    expect(d.title).toBe('פסטה ברוטב עגבניות 🍝')
    expect(d.ingredients).toEqual([
      { amount: '500 גרם', name: 'פסטה' },
      { amount: '1 פחית', name: 'עגבניות' },
    ])
    expect(d.steps).toEqual(['מבשלים את הפסטה.', 'מוסיפים את הרוטב.'])
    expect(d.tags).toEqual(['פסטה'])
  })

  it('parses a recipe from og:description on a site without JSON-LD', () => {
    const html =
      '<html><head><title>Blog</title><meta name="description" content="Ingredients: 2 cups flour, 1 egg, 1 cup milk. Method: Mix everything and fry."></head></html>'
    const d = parseRecipeHtml(html, 'https://blog.example/pancakes')
    expect(d.parsed_by).toBe('rules')
    expect(d.ingredients?.map((i) => i.name)).toEqual(['flour', 'egg', 'milk'])
    expect(d.steps).toEqual(['Mix everything and fry.'])
  })
})

describe('parseTikTokOEmbed', () => {
  const data = JSON.parse(fixture('tiktok-oembed.json'))
  const d = parseTikTokOEmbed(data, 'https://vm.tiktok.com/ZMabc123/')

  it('uses the caption first line (no hashtags) as title and parses the ingredients out of it', () => {
    expect(d.title).toBe('פנקייקים אווריריים ב-5 דקות 🥞')
    expect(d.source_type).toBe('tiktok')
    expect(d.source_url).toBe('https://vm.tiktok.com/ZMabc123/')
    expect(d.parsed_by).toBe('rules')
    expect(d.ingredients).toEqual([
      { amount: 'כוס', name: 'קמח' },
      { name: 'ביצה' },
      { amount: 'כוס', name: 'חלב' },
    ])
    expect(d.tags).toEqual(['פנקייק'])
    expect(d.description).toBe('פנקייקים אווריריים ב-5 דקות 🥞\n\nמאת @cookwithdana בטיקטוק')
    expect(d.image_url).toBe('https://p16-sign-va.tiktokcdn.com/obj/tos-maliva-p-0068/abc123~tplv-dmt-logom.jpeg')
  })

  it('keeps the whole caption as description when it has no recipe', () => {
    const t = parseTikTokOEmbed({ title: 'הכי טעים שיש 😍 מי רוצה מתכון?', author_unique_id: 'x' }, 'https://www.tiktok.com/@x/video/1')
    expect(t.parsed_by).toBe('none')
    expect(t.ingredients).toBeUndefined()
    expect(t.description).toBe('הכי טעים שיש 😍 מי רוצה מתכון?\n\nמאת @x בטיקטוק')
  })

  it('falls back to the author when the caption is only hashtags or empty', () => {
    expect(parseTikTokOEmbed({ title: '#fyp #food', author_unique_id: 'x' }, 'https://www.tiktok.com/@x/video/1').title).toBe(
      'מתכון מטיקטוק של @x',
    )
    expect(parseTikTokOEmbed({}, 'https://www.tiktok.com/@x/video/1').title).toBe('מתכון מטיקטוק')
  })

  it('shortens long captions at a word boundary', () => {
    const long = 'מתכון '.repeat(30)
    const t = parseTikTokOEmbed({ title: long }, 'https://www.tiktok.com/@x/video/1').title
    expect(t.length).toBeLessThanOrEqual(81)
    expect(t.endsWith('…')).toBe(true)
  })
})

describe('instagramCaption', () => {
  it('strips the likes/comments prefix and the quotes', () => {
    expect(instagramCaption('1,234 likes, 56 comments - chefnoa on December 1, 2026: "שלום\nעולם".')).toBe('שלום\nעולם')
    expect(instagramCaption('1,234 likes, 56 comments - chefnoa on December 1, 2026')).toBe('')
    expect(instagramCaption('Just a description')).toBe('Just a description')
  })
})

describe('helpers', () => {
  it('converts ISO-8601 durations to minutes', () => {
    expect(isoDurationToMinutes('PT15M')).toBe(15)
    expect(isoDurationToMinutes('PT1H30M')).toBe(90)
    expect(isoDurationToMinutes('P0DT0H45M')).toBe(45)
    expect(isoDurationToMinutes('P1DT2H')).toBe(1560)
    expect(isoDurationToMinutes('PT0.5H')).toBe(30)
    expect(isoDurationToMinutes('PT90S')).toBe(2)
    expect(isoDurationToMinutes('pt20m')).toBe(20)
    expect(isoDurationToMinutes('25')).toBe(25)
    expect(isoDurationToMinutes(10)).toBe(10)
    expect(isoDurationToMinutes('PT')).toBeNull()
    expect(isoDurationToMinutes('P')).toBeNull()
    expect(isoDurationToMinutes('20 minutes')).toBeNull()
    expect(isoDurationToMinutes(undefined)).toBeNull()
  })

  it('reads recipeYield shapes', () => {
    expect(parseYield('4-6 מנות')).toBe(4)
    expect(parseYield(['8', '8 servings'])).toBe(8)
    expect(parseYield(3)).toBe(3)
    expect(parseYield('a few')).toBeNull()
    expect(parseYield('0')).toBeNull()
    expect(parseYield(undefined)).toBeNull()
  })

  it('picks images from strings, arrays and objects', () => {
    const base = 'https://site.example/r/1'
    expect(pickImage('https://cdn.example/a.jpg', base)).toBe('https://cdn.example/a.jpg')
    expect(pickImage(['', 'b.jpg'], base)).toBe('https://site.example/r/b.jpg')
    expect(pickImage({ '@type': 'ImageObject', url: 'https://cdn.example/c.jpg' }, base)).toBe('https://cdn.example/c.jpg')
    expect(pickImage([{ url: 'https://cdn.example/d.jpg' }, 'x.jpg'], base)).toBe('https://cdn.example/d.jpg')
    expect(pickImage('javascript:alert(1)', base)).toBeNull()
    expect(pickImage(undefined, base)).toBeNull()
  })

  it('parses mixed instruction shapes', () => {
    expect(parseInstructions(['Mix.', { '@type': 'HowToStep', text: 'Bake.' }])).toEqual(['Mix.', 'Bake.'])
    expect(parseInstructions({ '@type': 'HowToSection', name: 'Only', itemListElement: { text: 'One' } })).toEqual(['One'])
    expect(parseInstructions('<ol><li>Step 1. Boil</li><li>Step 2. Drain</li></ol>')).toEqual(['Boil', 'Drain'])
    expect(parseInstructions(undefined)).toEqual([])
  })

  it('splits ingredient lines conservatively', () => {
    expect(splitIngredient('חצי כוס שמן')).toEqual({ amount: 'חצי כוס', name: 'שמן' })
    expect(splitIngredient('חציל גדול')).toEqual({ name: 'חציל גדול' })
    expect(splitIngredient('1½ cups milk')).toEqual({ amount: '1½ cups', name: 'milk' })
    expect(splitIngredient('2-3 שיני שום')).toEqual({ amount: '2-3', name: 'שיני שום' })
    expect(splitIngredient('salt to taste')).toEqual({ name: 'salt to taste' })
  })

  it('decodes entities and skips broken JSON-LD', () => {
    expect(decodeEntities('a &amp; b &#39;c&#x27; &quot;d&quot; &unknown;')).toBe('a & b \'c\' "d" &unknown;')
    expect(extractJsonLd('<script type="application/ld+json">{bad</script><script type="application/ld+json">{"a":1}</script>')).toEqual([
      { a: 1 },
    ])
    expect(findRecipe({ '@type': 'WebPage' })).toBeNull()
    expect(findRecipe({ '@graph': [{ '@type': 'http://schema.org/Recipe', name: 'x' }] })).toEqual({
      '@type': 'http://schema.org/Recipe',
      name: 'x',
    })
  })
})

describe('splitIngredient units', () => {
  it('keeps short gram and ml spellings with the amount', () => {
    expect(splitIngredient('100 גר שום')).toEqual({ amount: '100 גר', name: 'שום' })
    expect(splitIngredient('120 מ״ל שמן זית')).toEqual({ amount: '120 מ״ל', name: 'שמן זית' })
    expect(splitIngredient('2 גרידת לימון')).toEqual({ amount: '2', name: 'גרידת לימון' })
  })
})
