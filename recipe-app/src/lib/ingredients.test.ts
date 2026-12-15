import { describe, expect, it } from 'vitest'
import { formatQuantity, ingredientsInStep, normalizeIngredient, scaleAmount, scaleIngredient } from './ingredients'

describe('normalizeIngredient', () => {
  it('moves a unit stuck in the name into the amount and spells it out', () => {
    expect(normalizeIngredient({ amount: '100', name: 'גר שום (ראש שום אחד)' })).toEqual({
      amount: '100 גרם',
      name: 'שום (ראש שום אחד)',
    })
    expect(normalizeIngredient({ amount: '120', name: 'מל שמן זית' })).toEqual({ amount: '120 מ״ל', name: 'שמן זית' })
  })
  it('expands short units in the amount', () => {
    expect(normalizeIngredient({ amount: '120 מל', name: 'שמן זית' })).toEqual({ amount: '120 מ״ל', name: 'שמן זית' })
    expect(normalizeIngredient({ amount: '200 ג׳', name: 'קמח' })).toEqual({ amount: '200 גרם', name: 'קמח' })
  })
  it('leaves normal rows alone', () => {
    expect(normalizeIngredient({ amount: '2 כוסות', name: 'קמח' })).toEqual({ amount: '2 כוסות', name: 'קמח' })
    expect(normalizeIngredient({ name: 'מלח לפי הטעם' })).toEqual({ name: 'מלח לפי הטעם' })
    expect(normalizeIngredient({ amount: 'חופן', name: 'פטרוזיליה' })).toEqual({ amount: 'חופן', name: 'פטרוזיליה' })
  })
})

describe('formatQuantity', () => {
  it('uses kitchen fractions and rounds big numbers', () => {
    expect(formatQuantity(1.5)).toBe('1½')
    expect(formatQuantity(0.5)).toBe('½')
    expect(formatQuantity(0.33)).toBe('⅓')
    expect(formatQuantity(2)).toBe('2')
    expect(formatQuantity(12.4)).toBe('12')
    expect(formatQuantity(243)).toBe('245')
  })
})

describe('scaleAmount', () => {
  it('multiplies numbers, fractions and ranges', () => {
    expect(scaleAmount('2 כוסות', 2)).toBe('4 כוסות')
    expect(scaleAmount('1/2 כוס', 3)).toBe('1½ כוסות')
    expect(scaleAmount('½ כפית', 2)).toBe('1 כפית')
    expect(scaleAmount('1 וחצי כוסות', 2)).toBe('3 כוסות')
    expect(scaleAmount('2-3 שיניים', 2)).toBe('4-6 שיניים')
    expect(scaleAmount('100 גרם', 1.5)).toBe('150 גרם')
    expect(scaleAmount('חצי כוס', 2)).toBe('1 כוס')
  })
  it('turns plurals back to singular', () => {
    expect(scaleAmount('2 כוסות', 0.5)).toBe('1 כוס')
  })
  it('treats a lone unit as one', () => {
    expect(scaleAmount('כוס', 2)).toBe('2 כוסות')
  })
  it('leaves amounts without a number', () => {
    expect(scaleAmount('קורט', 2)).toBe('קורט')
    expect(scaleAmount('לפי הטעם', 3)).toBe('לפי הטעם')
  })
})

describe('scaleIngredient', () => {
  it('normalizes first, then scales', () => {
    expect(scaleIngredient({ amount: '100', name: 'גר שום' }, 2)).toEqual({ amount: '200 גרם', name: 'שום' })
    expect(scaleIngredient({ name: 'מלח' }, 2)).toEqual({ name: 'מלח' })
  })
})

describe('ingredientsInStep', () => {
  const ings = [
    { amount: '2 כוסות', name: 'קמח' },
    { amount: '3', name: 'ביצים' },
    { amount: '120 מ״ל', name: 'שמן זית' },
    { name: 'לציפוי:' },
    { name: 'מלח לפי הטעם' },
    { amount: '1', name: 'בצל' },
  ]
  it('finds ingredients named in a step, with Hebrew prefixes', () => {
    expect(ingredientsInStep('מערבבים את הביצה והקמח עם קורט מלח', ings)).toEqual([0, 1, 4])
    expect(ingredientsInStep('מחממים בשמן ומטגנים את הבצל', ings)).toEqual([2, 5])
  })
  it('does not match inside other words', () => {
    expect(ingredientsInStep('אופים 20 דקות', ings)).toEqual([])
    expect(ingredientsInStep('מבשלים במים רותחים', [{ amount: '120 גרם', name: 'מי בישול פסטה' }])).toEqual([])
  })
})
