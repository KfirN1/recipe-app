import { describe, expect, it } from 'vitest'
import { emptyRecipe } from '../../lib/types'
import { dedupeTags, formFromRecipe, LIMITS, move, parseRecipeForm, sourceTypeFor, validateRecipe } from './validate'

const form = (patch: Partial<ReturnType<typeof formFromRecipe>> = {}) => ({ ...formFromRecipe({ title: 'שקשוקה' }), ...patch })

describe('parseRecipeForm', () => {
  it('accepts a minimal recipe', () => {
    const { input, errors } = parseRecipeForm(form())
    expect(errors).toEqual({})
    expect(input).toEqual({ ...emptyRecipe(), title: 'שקשוקה' })
  })
  it('requires a title', () => {
    expect(parseRecipeForm(form({ title: '   ' })).errors.title).toBeTruthy()
  })
  it('enforces the DB title length', () => {
    expect(parseRecipeForm(form({ title: 'א'.repeat(LIMITS.title) })).errors.title).toBeUndefined()
    expect(parseRecipeForm(form({ title: 'א'.repeat(LIMITS.title + 1) })).errors.title).toBeTruthy()
  })
  it('parses numbers and checks DB ranges', () => {
    const ok = parseRecipeForm(form({ servings: ' 4 ', prep_minutes: '0', cook_minutes: '10000' }))
    expect(ok.errors).toEqual({})
    expect([ok.input.servings, ok.input.prep_minutes, ok.input.cook_minutes]).toEqual([4, 0, 10000])
    expect(parseRecipeForm(form({ servings: '0' })).errors.servings).toBeTruthy()
    expect(parseRecipeForm(form({ servings: '1001' })).errors.servings).toBeTruthy()
    expect(parseRecipeForm(form({ cook_minutes: '10001' })).errors.cook_minutes).toBeTruthy()
    expect(parseRecipeForm(form({ prep_minutes: '1.5' })).errors.prep_minutes).toBeTruthy()
    expect(parseRecipeForm(form({ prep_minutes: 'abc' })).errors.prep_minutes).toBeTruthy()
  })
  it('checks the source URL like the DB does and sets the source type', () => {
    expect(parseRecipeForm(form({ source_url: 'ftp://x' })).errors.source_url).toBeTruthy()
    expect(parseRecipeForm(form({ source_url: 'https://x.co/' + 'a'.repeat(2000) })).errors.source_url).toBeTruthy()
    const tt = parseRecipeForm(form({ source_url: 'https://www.tiktok.com/@a/video/1' }))
    expect(tt.errors).toEqual({})
    expect(tt.input.source_type).toBe('tiktok')
    expect(parseRecipeForm(form({ source_url: '' , source_type: 'website'})).input.source_type).toBe('manual')
  })
  it('drops empty rows, trims and requires a name for an amount', () => {
    const { input, errors } = parseRecipeForm(
      form({ ingredients: [{ name: ' ביצים ', amount: ' 4 ' }, { name: '', amount: '' }, { name: 'מלח', amount: '' }], steps: [' לערבב ', '  '] }),
    )
    expect(errors).toEqual({})
    expect(input.ingredients).toEqual([{ name: 'ביצים', amount: '4' }, { name: 'מלח' }])
    expect(input.steps).toEqual(['לערבב'])
    expect(parseRecipeForm(form({ ingredients: [{ name: '', amount: '2 כוסות' }] })).errors.ingredients).toBeTruthy()
  })
  it('checks text limits', () => {
    expect(parseRecipeForm(form({ description: 'א'.repeat(5001) })).errors.description).toBeTruthy()
    expect(parseRecipeForm(form({ notes: 'א'.repeat(10001) })).errors.notes).toBeTruthy()
    expect(parseRecipeForm(form({ categories: ['א'.repeat(51)] })).errors.categories).toBeTruthy()
    expect(parseRecipeForm(form({ tags: ['א'.repeat(41)] })).errors.tags).toBeTruthy()
  })
  it('round-trips through formFromRecipe', () => {
    const r = { ...emptyRecipe(), title: 'x', servings: 2, tags: ['a'], ingredients: [{ name: 'n', amount: '1' }], steps: ['s'], notes: 'n' }
    expect(parseRecipeForm(formFromRecipe(r)).input).toEqual(r)
  })
})

describe('validateRecipe', () => {
  it('accepts the empty recipe with a title', () => {
    expect(validateRecipe({ ...emptyRecipe(), title: 'x' })).toEqual({})
  })
})

describe('helpers', () => {
  it('dedupeTags trims, strips # and removes duplicates', () => {
    expect(dedupeTags([' #מהיר', 'מהיר', '', 'טבעוני '])).toEqual(['מהיר', 'טבעוני'])
  })
  it('move swaps neighbours and ignores out-of-range moves', () => {
    expect(move([1, 2, 3], 0, 1)).toEqual([2, 1, 3])
    expect(move([1, 2, 3], 2, -1)).toEqual([1, 3, 2])
    expect(move([1, 2, 3], 0, -1)).toEqual([1, 2, 3])
  })
  it('sourceTypeFor', () => {
    expect(sourceTypeFor('https://instagram.com/p/1', 'manual')).toBe('instagram')
    expect(sourceTypeFor('https://ynet.co.il/food', 'manual')).toBe('website')
    expect(sourceTypeFor('https://youtube.com/x', 'other')).toBe('other')
    expect(sourceTypeFor(null, 'tiktok')).toBe('manual')
  })
})
