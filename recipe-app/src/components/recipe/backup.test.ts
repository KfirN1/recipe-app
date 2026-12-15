import { describe, expect, it } from 'vitest'
import { emptyRecipe } from '../../lib/types'
import { parseBackup, recipeFromBackup } from './backup'

const me = '11111111-1111-1111-1111-111111111111'

describe('parseBackup', () => {
  it('rejects files that are not our backup', () => {
    expect(() => parseBackup({ foo: 1 }, me)).toThrow()
    expect(() => parseBackup([], me)).toThrow()
    expect(() => parseBackup({ app: 'recipe-app', version: 2, recipes: [] }, me)).toThrow()
  })
  it('parses recipes and shopping items, skipping invalid rows', () => {
    const file = {
      app: 'recipe-app',
      version: 1,
      recipes: [
        { ...emptyRecipe(), id: 'old-1', title: 'שקשוקה', tags: ['מהיר'], image_path: `${me}/a.jpg`, shared_from: 'zzz' },
        { id: 'old-2', title: '' },
        { id: 'old-3', title: 'x', servings: 5000 },
        'nonsense',
      ],
      shopping_items: [
        { text: 'ביצים', checked: true, recipe_id: 'old-1' },
        { text: '' },
        { text: 'חלב', recipe_id: null },
      ],
    }
    const p = parseBackup(file, me)
    expect(p.recipes).toHaveLength(1)
    expect(p.recipes[0].oldId).toBe('old-1')
    expect(p.recipes[0].input).toEqual({ ...emptyRecipe(), title: 'שקשוקה', tags: ['מהיר'], image_path: `${me}/a.jpg` })
    expect(p.shoppingItems).toEqual([
      { text: 'ביצים', checked: true, oldRecipeId: 'old-1' },
      { text: 'חלב', checked: false, oldRecipeId: null },
    ])
    expect(p.skipped).toBe(4)
  })
})

describe('recipeFromBackup', () => {
  it("drops another account's image path and fixes odd values", () => {
    const r = recipeFromBackup(
      { title: 'x', image_path: 'other-user/a.jpg', source_type: 'weird', ingredients: ['מלח', { name: 'פלפל', amount: 'קורט' }, { amount: '1' }] },
      me,
    )
    expect(r?.image_path).toBeNull()
    expect(r?.source_type).toBe('manual')
    expect(r?.ingredients).toEqual([{ name: 'מלח' }, { name: 'פלפל', amount: 'קורט' }])
  })
})
