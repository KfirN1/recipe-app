import { describe, expect, it } from 'vitest'
import { applySuggestion, reasonText, suggestCategories } from './categorize'

const ing = (...names: string[]) => names.map((name) => ({ name }))
const cats = (title: string, ...names: string[]) => suggestCategories({ title, ingredients: ing(...names) }).categories

describe('suggestCategories', () => {
  it('finds dairy recipes and says why', () => {
    const s = suggestCategories({ title: 'פסטה ברוטב שמנת', ingredients: ing('פסטה פנה', 'שמנת מתוקה', 'גבינת פרמזן', 'שום') })
    expect(s.categories).toEqual(['חלבי'])
    expect(s.reasons['חלבי']).toEqual(['שמנת מתוקה', 'גבינת פרמזן'])
    expect(reasonText(s)).toBe('בגלל: שמנת מתוקה, גבינת פרמזן')
  })

  it('finds meat recipes, with Hebrew prefixes', () => {
    expect(cats('מיני פאי עוף', '250 גרם עוף טחון', 'חצי קישוא', 'תפוח אדמה', 'כפית שמן זית')).toEqual(['בשרי'])
    expect(cats('', 'והבשר הטחון')).toEqual(['בשרי'])
    expect(cats('', 'פטה כבד')).toEqual(['בשרי'])
  })

  it('pareve and vegan', () => {
    expect(cats('', 'קמח', 'ביצים', 'סוכר')).toEqual(['פרווה'])
    expect(cats('', 'פילה סלמון', 'לימון')).toEqual(['פרווה'])
    expect(cats('', 'עדשים', 'בצל', 'כמון')).toEqual(['פרווה', 'טבעוני'])
    expect(cats('')).toEqual([])
  })

  it('plant milks and egg whites are not dairy', () => {
    expect(cats('', 'חלב קוקוס', 'אורז')).toEqual(['פרווה', 'טבעוני'])
    expect(cats('', 'שמנת צמחית', 'שוקולד מריר')).toEqual(['פרווה', 'טבעוני'])
    expect(cats('', '3 חלבונים', 'סוכר')).toEqual(['פרווה'])
    expect(cats('', 'אבקת מרק בטעם עוף')).toEqual(['פרווה', 'טבעוני'])
    expect(cats('', 'חמאת בוטנים')).toEqual(['פרווה', 'טבעוני'])
  })

  it('meat and dairy together is a conflict, with no kashrut category', () => {
    const s = suggestCategories({ title: '', ingredients: ing('חזה עוף', 'חמאה') })
    expect(s.categories).toEqual([])
    expect(s.conflict).toEqual({ dairy: ['חמאה'], meat: ['חזה עוף'] })
    expect(reasonText(s)).toContain('גם בשר')
  })

  it('guesses the kind of dish from the title', () => {
    expect(cats('עוגת גבינה אפויה', 'גבינה לבנה', 'ביצים')).toEqual(['חלבי', 'קינוחים'])
    expect(cats('מרק עדשים כתומות', 'עדשים')).toEqual(['פרווה', 'טבעוני', 'מרקים'])
    expect(cats('שקשוקה', 'עגבניות', 'ביצים')).toEqual(['פרווה', 'ארוחת בוקר'])
    expect(cats('Chocolate cake', 'butter', 'flour')).toEqual(['חלבי', 'קינוחים'])
  })
})

describe('applySuggestion', () => {
  it('adds suggestions to an empty recipe and keeps them auto', () => {
    expect(applySuggestion([], [], ['חלבי', 'קינוחים'])).toEqual({ categories: ['חלבי', 'קינוחים'], auto: ['חלבי', 'קינוחים'] })
  })

  it('replaces an automatic choice when the ingredients change', () => {
    expect(applySuggestion(['חלבי', 'עיקריות'], ['חלבי'], ['בשרי'])).toEqual({ categories: ['בשרי', 'עיקריות'], auto: ['בשרי'] })
  })

  it('leaves a group alone once the user chose in it', () => {
    expect(applySuggestion(['פרווה'], [], ['חלבי'])).toEqual({ categories: ['פרווה'], auto: [] })
    // a dish chosen by hand stays, while kashrut is still automatic
    expect(applySuggestion(['עיקריות'], [], ['בשרי', 'מרקים']).categories).toEqual(['בשרי', 'עיקריות'])
  })

  it('does not bring back a suggestion the user removed', () => {
    expect(applySuggestion([], [], ['חלבי'], ['חלבי'])).toEqual({ categories: [], auto: [] })
  })
})

describe('dish words with final letters', () => {
  it('matches לחם', () => {
    expect(cats('לחם מחמצת', 'קמח', 'מים')).toEqual(['פרווה', 'טבעוני', 'מאפים'])
  })
})
