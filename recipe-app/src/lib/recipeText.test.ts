import { describe, expect, it } from 'vitest'
import { buildRecipeText } from './recipeText'

describe('buildRecipeText', () => {
  it('lists details, ingredients and numbered steps', () => {
    const text = buildRecipeText({
      title: 'פסטה',
      servings: 2,
      prep_minutes: null,
      cook_minutes: 15,
      ingredients: [{ name: 'לרוטב:' }, { amount: '100', name: 'גר שום' }, { name: 'מלח' }],
      steps: ['מבשלים פסטה', ' מטגנים שום '],
      source_url: 'https://example.com/p',
    })
    expect(text).toBe(
      '🍽️ פסטה\n\n2 מנות · בישול 15 דק׳\n\nמצרכים:\nלרוטב:\n• 100 גרם שום\n• מלח\n\nאופן ההכנה:\n1. מבשלים פסטה\n2. מטגנים שום\n\nמקור: https://example.com/p',
    )
  })

  it('skips empty parts', () => {
    expect(
      buildRecipeText({ title: 'טוסט', servings: null, prep_minutes: null, cook_minutes: null, ingredients: [], steps: [], source_url: null }),
    ).toBe('🍽️ טוסט')
  })
})
