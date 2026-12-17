import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseRecipeText } from './text.ts'

describe('parseRecipeText: Hebrew captions', () => {
  it('reads headings, emoji bullets, numbered steps, servings, times and hashtags', () => {
    const t = parseRecipeText(`עוגת שמרים של סבתא 😍 הכי אוורירית שיש!
ל-12 פרוסות | ל-8 מנות
הכנה: 20 דק' | אפייה: 35 דקות

🛒 מצרכים:
✅ 3 כוסות קמח
✅ 1 כף שמרים יבשים
✅ חצי כוס סוכר
✅ 2 ביצים
▪️ קורט מלח

👩‍🍳 אופן ההכנה:
1. מערבבים את כל היבשים בקערה.
2. מוסיפים ביצים ולשים 10 דקות.
3. אופים בחום 180 מעלות.

לינק למתכון המלא בביו 💕
#עוגתשמרים #אפייה #fyp #מתכון`)
    expect(t.found).toBe(true)
    expect(t.title).toBe('עוגת שמרים של סבתא 😍 הכי אוורירית שיש!')
    expect(t.ingredients).toEqual([
      { amount: '3 כוסות', name: 'קמח' },
      { amount: '1 כף', name: 'שמרים יבשים' },
      { amount: 'חצי כוס', name: 'סוכר' },
      { amount: '2', name: 'ביצים' },
      { amount: 'קורט', name: 'מלח' },
    ])
    expect(t.steps).toEqual(['מערבבים את כל היבשים בקערה.', 'מוסיפים ביצים ולשים 10 דקות.', 'אופים בחום 180 מעלות.'])
    expect(t.servings).toBe(8)
    expect(t.prep_minutes).toBe(20)
    expect(t.cook_minutes).toBe(35)
    expect(t.tags).toEqual(['עוגתשמרים', 'אפייה'])
    expect(t.intro).toBe('עוגת שמרים של סבתא 😍 הכי אוורירית שיש!')
  })

  it('keeps sub-sections ("לבצק:", "לרוטב:") as rows without an amount', () => {
    const t = parseRecipeText(`פסטה ברוטב
מצרכים:
לבצק:
2 כוסות קמח
3 ביצים
לרוטב:
1 פחית עגבניות
שום
הכנה:
לשים בצק ומבשלים.`)
    expect(t.ingredients).toEqual([
      { name: 'לבצק:' },
      { amount: '2 כוסות', name: 'קמח' },
      { amount: '3', name: 'ביצים' },
      { name: 'לרוטב:' },
      { amount: '1 פחית', name: 'עגבניות' },
      { name: 'שום' },
    ])
    expect(t.steps).toEqual(['לשים בצק ומבשלים.'])
  })

  it('splits an inline comma list after the heading', () => {
    const t = parseRecipeText('פנקייקים אווריריים ב-5 דקות 🥞\nמצרכים: כוס קמח, ביצה, כוס חלב')
    expect(t.ingredients).toEqual([
      { amount: 'כוס', name: 'קמח' },
      { name: 'ביצה' },
      { amount: 'כוס', name: 'חלב' },
    ])
    expect(t.title).toBe('פנקייקים אווריריים ב-5 דקות 🥞')
    expect(t.found).toBe(true)
  })

  it('handles a one-paragraph caption with inline headings and numbered steps', () => {
    const t = parseRecipeText(
      'שקשוקה מהירה מצרכים: 4 ביצים, 2 עגבניות, 1 בצל, כף שמן זית אופן הכנה: 1. מטגנים את הבצל. 2. מוסיפים עגבניות ומבשלים 10 דקות. 3. שוברים פנימה את הביצים.',
    )
    expect(t.title).toBe('שקשוקה מהירה')
    expect(t.ingredients.map((i) => i.name)).toEqual(['ביצים', 'עגבניות', 'בצל', 'שמן זית'])
    expect(t.steps).toEqual(['מטגנים את הבצל.', 'מוסיפים עגבניות ומבשלים 10 דקות.', 'שוברים פנימה את הביצים.'])
  })

  it('splits one long step paragraph into sentences', () => {
    const long =
      'מחממים תנור ל-180 מעלות ומשמנים תבנית עגולה. בקערה גדולה מערבבים קמח, סוכר, קקאו ואבקת אפייה עד שהכל אחיד. מוסיפים ביצים, שמן וחלב ומערבבים היטב בלי להגזים. יוצקים לתבנית ואופים כשלושים וחמש דקות עד שקיסם יוצא נקי.'
    const t = parseRecipeText(`עוגת שוקולד\nמצרכים:\n2 כוסות קמח\nאופן הכנה:\n${long}`)
    expect(t.steps).toHaveLength(4)
    expect(t.steps[0]).toBe('מחממים תנור ל-180 מעלות ומשמנים תבנית עגולה.')
  })

  it('guesses ingredients and steps without headings', () => {
    const t = parseRecipeText(`סלט טונה בשתי דקות
1 קופסת טונה
2 כפות מיונז
חצי בצל קצוץ
1. מערבבים הכל
2. מגישים עם לחם`)
    expect(t.ingredients).toEqual([
      { amount: '1', name: 'קופסת טונה' },
      { amount: '2 כפות', name: 'מיונז' },
      { amount: 'חצי', name: 'בצל קצוץ' },
    ])
    expect(t.steps).toEqual(['מערבבים הכל', 'מגישים עם לחם'])
    expect(t.title).toBe('סלט טונה בשתי דקות')
  })

  it('does not mistake "הכנה: 15 דקות" for the instructions heading', () => {
    const t = parseRecipeText('מרק עדשים\nהכנה: 15 דקות\nבישול: שעה\nמצרכים:\n1 כוס עדשים\nאופן הכנה:\nמבשלים הכל יחד.')
    expect(t.prep_minutes).toBe(15)
    expect(t.cook_minutes).toBe(60)
    expect(t.steps).toEqual(['מבשלים הכל יחד.'])
    expect(t.ingredients).toEqual([{ amount: '1 כוס', name: 'עדשים' }])
  })
})

describe('parseRecipeText: English and mixed', () => {
  it('reads English headings and "serves"', () => {
    const t = parseRecipeText(`Easy banana bread 🍌
Serves 6
Ingredients:
- 3 ripe bananas
- 2 cups flour
- 1 tsp baking soda
Instructions:
Step 1: Mash the bananas.
Step 2: Mix in the flour and soda.
Step 3: Bake for 50 minutes.
#bananabread #baking #foryou`)
    expect(t.servings).toBe(6)
    expect(t.ingredients).toEqual([
      { amount: '3', name: 'ripe bananas' },
      { amount: '2 cups', name: 'flour' },
      { amount: '1 tsp', name: 'baking soda' },
    ])
    expect(t.steps).toEqual(['Mash the bananas.', 'Mix in the flour and soda.', 'Bake for 50 minutes.'])
    expect(t.tags).toEqual(['bananabread', 'baking'])
  })

  it('handles a Hebrew caption with English ingredient names', () => {
    const t = parseRecipeText('בולונז מהיר\nמצרכים:\n500 גרם בשר טחון\n1 קופסת passata\nהכנה:\nמטגנים את הבשר ומוסיפים את הרוטב.')
    expect(t.ingredients).toEqual([
      { amount: '500 גרם', name: 'בשר טחון' },
      { amount: '1', name: 'קופסת passata' },
    ])
    expect(t.steps).toHaveLength(1)
  })
})

describe('parseRecipeText: no recipe', () => {
  it('returns found=false for chat text, keeping it as the intro', () => {
    const t = parseRecipeText('איזה יום מושלם בים 🌊☀️ מי בא איתי מחר? #summer #fyp')
    expect(t.found).toBe(false)
    expect(t.ingredients).toEqual([])
    expect(t.steps).toEqual([])
    expect(t.tags).toEqual(['summer'])
    expect(t.intro).toBe('איזה יום מושלם בים 🌊☀️ מי בא איתי מחר?')
  })

  it('a single line with a number is not a recipe', () => {
    expect(parseRecipeText('3 טיפים לעוגה מושלמת 👇').found).toBe(false)
    expect(parseRecipeText('Tangy, buttery lemon bars.').found).toBe(false)
  })

  it('handles empty input and hashtags only', () => {
    expect(parseRecipeText('').found).toBe(false)
    expect(parseRecipeText('#fyp #food').title).toBeUndefined()
  })

  it('a long spoken transcript without structure is not forced into a recipe', () => {
    const t = parseRecipeText(
      'היי לכולם היום אני מראה לכם משהו שאני מכינה כל שבוע והילדים פשוט מתים על זה אז תישארו עד הסוף כי יש טריק קטן שמשנה הכל',
    )
    expect(t.found).toBe(false)
  })
})

describe('parseRecipeText: story screenshots', () => {
  // The text of an Instagram story, as the phone copies it from the picture: every sentence is
  // wrapped over short lines, and the headings have no colon ("מצרכים למילוי", "לפירה").
  const story = readFileSync(new URL('./fixtures/story-screenshot.txt', import.meta.url), 'utf8')

  it('reads headings without a colon and the ingredient sections', () => {
    const r = parseRecipeText(story)
    expect(r.title).toBe('מיני פאי עוף')
    expect(r.ingredients[0]).toEqual({ name: 'למילוי:' })
    expect(r.ingredients[1]).toEqual({ amount: '250 גרם', name: 'עוף טחון' })
    expect(r.ingredients.map((i) => i.name)).toContain('לפירה:')
    expect(r.ingredients).toContainEqual({ amount: '3-2 כפות', name: 'מים חמים או ממי הבישול' })
    expect(r.ingredients).toHaveLength(12)
  })

  it('joins the wrapped lines back into steps', () => {
    const r = parseRecipeText(story)
    expect(r.steps).toEqual([
      'מבשלים את תפוח האדמה עד שהוא ממש רך',
      'מועכים עם מים ושמן זית עד שמתקבל פירה קרמי ורך',
      'במחבת מבשלים מעט את הירקות',
      'מוסיפים את העוף הטחון ומפוררים היטב',
      'מוסיפים עגבנייה ומים',
      'מכסים ומבשלים על אש נמוכה בערך 15-20 דקות',
      'משאירים את התערובת קצת עסיסית ולא מייבשים',
      'שמים בתבנית מאפינס שכבה של תערובת העוף ומעל שכבה נדיבה של פירה',
      'אופים על 180 מעלות בערך 10-15 דקות רק עד שהכל מתייצב ונשאר רך',
    ])
  })

  it('leaves one-step-per-line captions alone', () => {
    const r = parseRecipeText('אופן הכנה:\nמערבבים את הקמח עם הסוכר.\nמוסיפים ביצים ומערבבים היטב.\nואז אופים 30 דקות.')
    expect(r.steps).toHaveLength(3)
  })
})
