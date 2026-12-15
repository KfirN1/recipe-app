import { describe, expect, it } from 'vitest'
import { aisleOf } from './aisles'

const aisle = (t: string) => aisleOf(t).key

describe('aisleOf', () => {
  it('sorts common Hebrew items', () => {
    expect(aisle('חלב')).toBe('dairy')
    expect(aisle('3 ביצים')).toBe('dairy')
    expect(aisle('2 כוסות קמח')).toBe('pantry')
    expect(aisle('עגבניות')).toBe('produce')
    expect(aisle('100 גרם שום')).toBe('produce')
    expect(aisle('חזה עוף')).toBe('meat')
    expect(aisle('לחם')).toBe('bakery')
    expect(aisle('נייר טואלט')).toBe('home')
  })
  it('lets the main noun win', () => {
    expect(aisle('רסק עגבניות')).toBe('pantry')
    expect(aisle('שמן זית')).toBe('spices')
    expect(aisle('פלפל שחור')).toBe('spices')
    expect(aisle('פלפל אדום')).toBe('produce')
    expect(aisle('גבינה צהובה')).toBe('dairy')
  })
  it('falls back to "other"', () => {
    expect(aisle('מתנה לסבתא')).toBe('other')
  })
})
