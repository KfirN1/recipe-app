import { describe, expect, it } from 'vitest'
import { allTags, emptyFilter, filterRecipes, normalize, searchText } from './filter'

const r = (title: string, extra: Partial<{ tags: string[]; category: string | null; is_favorite: boolean; ing: string[]; folders: string[] }> = {}) => ({
  title,
  tags: extra.tags ?? [],
  categories: extra.category ? [extra.category] : [],
  folder_ids: extra.folders ?? [],
  is_favorite: extra.is_favorite ?? false,
  ingredients: (extra.ing ?? []).map((name) => ({ name })),
})

const shakshuka = r('שקשוקה', { tags: ['מהיר'], category: 'ארוחת בוקר', ing: ['ביצים', 'עגבניות'], is_favorite: true })
const pasta = r('Pasta Pomodoro', { tags: ['איטלקי', 'מהיר'], category: 'עיקריות', ing: ['פסטה', 'עגבניות'] })
const cake = r('עוגת שוקולד', { tags: ['מתוק'], category: 'קינוחים', ing: ['קמח', 'שוקולד מריר'], folders: ['kids'] })
const all = [shakshuka, pasta, cake]

describe('normalize', () => {
  it('lower-cases, strips niqqud and quotes, collapses spaces', () => {
    expect(normalize('  שָׁלוֹם   World ')).toBe('שלום world')
    expect(normalize('צ׳יפס "ביתי"')).toBe('ציפס ביתי')
  })
})

describe('filterRecipes', () => {
  it('returns everything for an empty filter', () => {
    expect(filterRecipes(all, emptyFilter())).toEqual(all)
  })
  it('matches title, case-insensitive', () => {
    expect(filterRecipes(all, { ...emptyFilter(), query: 'pasta' })).toEqual([pasta])
  })
  it('matches ingredient names, tags and category', () => {
    expect(filterRecipes(all, { ...emptyFilter(), query: 'עגבניות' })).toEqual([shakshuka, pasta])
    expect(filterRecipes(all, { ...emptyFilter(), query: 'איטלקי' })).toEqual([pasta])
    expect(filterRecipes(all, { ...emptyFilter(), query: 'קינוחים' })).toEqual([cake])
  })
  it('needs every word (AND), in any order', () => {
    expect(filterRecipes(all, { ...emptyFilter(), query: 'עגבניות ביצים' })).toEqual([shakshuka])
    expect(filterRecipes(all, { ...emptyFilter(), query: 'עגבניות קמח' })).toEqual([])
  })
  it('matches partial words', () => {
    expect(filterRecipes(all, { ...emptyFilter(), query: 'שוקו' })).toEqual([cake])
  })
  it('filters by category, tag and favorites, combined with the query', () => {
    expect(filterRecipes(all, { ...emptyFilter(), category: 'עיקריות' })).toEqual([pasta])
    expect(filterRecipes(all, { ...emptyFilter(), tag: 'מהיר' })).toEqual([shakshuka, pasta])
    expect(filterRecipes(all, { ...emptyFilter(), favoritesOnly: true })).toEqual([shakshuka])
    expect(filterRecipes(all, { ...emptyFilter(), tag: 'מהיר', query: 'פסטה' })).toEqual([pasta])
  })
  it('uses a precomputed index when given', () => {
    const index = new Map(all.map((x) => [x, searchText(x)]))
    index.set(cake, 'מילה-סודית')
    expect(filterRecipes(all, { ...emptyFilter(), query: 'סודית' }, index)).toEqual([cake])
  })
  it('stays fast with 200+ recipes', () => {
    const many = Array.from({ length: 1000 }, (_, i) => r(`מתכון ${i}`, { tags: ['a', 'b'], ing: ['x', 'y', 'z'] }))
    const t = performance.now()
    for (let k = 0; k < 20; k++) filterRecipes(many, { ...emptyFilter(), query: 'מתכון 99' })
    expect(performance.now() - t).toBeLessThan(500)
  })
})

describe('allTags', () => {
  it('lists unique tags, most used first', () => {
    expect(allTags(all)).toEqual(['מהיר', 'איטלקי', 'מתוק'])
  })
})

describe('folders', () => {
  it('filters by folder', () => {
    expect(filterRecipes(all, { ...emptyFilter(), folder: 'kids' })).toEqual([cake])
  })
})
