import { describe, expect, it } from 'vitest'
import type { ShoppingItemWithRecipe } from '../../lib/api/shopping'
import { buildLines, groupByAisle, groupByRecipe, mergeKey } from './lines'

let n = 0
function item(text: string, opts: Partial<ShoppingItemWithRecipe> = {}): ShoppingItemWithRecipe {
  n++
  return {
    id: `id${n}`,
    list_id: 'l',
    user_id: 'u',
    text,
    recipe_id: null,
    recipe_title: null,
    checked: false,
    created_at: `2026-12-16T10:00:${String(n).padStart(2, '0')}Z`,
    ...opts,
  }
}

describe('mergeKey', () => {
  it('ignores case, punctuation and notes', () => {
    expect(mergeKey('חלב.')).toBe(mergeKey('חלב'))
    expect(mergeKey('שום (ראש אחד)')).toBe('שום')
  })
})

describe('buildLines', () => {
  it('merges the same item and adds up the amounts', () => {
    const lines = buildLines([
      item('2 כוסות קמח', { recipe_id: 'r1', recipe_title: 'עוגה' }),
      item('חלב'),
      item('כוס קמח', { recipe_id: 'r2', recipe_title: 'פנקייק' }),
      item('חלב', { added_by: 'b' }),
    ])
    expect(lines.map((l) => [l.name, l.detail, l.items.length])).toEqual([
      ['קמח', '2 כוסות + כוס', 2],
      ['חלב', '×2', 2],
    ])
    expect(lines[0].recipes.map((r) => r.title)).toEqual(['עוגה', 'פנקייק'])
    expect(lines[1].addedBy).toEqual(['b'])
  })

  it('keeps a bought item apart from a new one', () => {
    const lines = buildLines([item('חלב', { checked: true }), item('חלב')])
    expect(lines.map((l) => [l.name, l.checked])).toEqual([
      ['חלב', true],
      ['חלב', false],
    ])
  })

  it('spells out short units', () => {
    expect(buildLines([item('100 גר שום')])[0]).toMatchObject({ name: 'שום', detail: '100 גרם' })
  })
})

describe('groupByAisle', () => {
  it('groups in supermarket order and sinks done groups', () => {
    const groups = groupByAisle([item('חלב', { checked: true }), item('לחם'), item('עגבניות'), item('קמח')])
    expect(groups.map((g) => [g.title, g.done])).toEqual([
      ['ירקות ופירות', false],
      ['לחם ומאפים', false],
      ['יבשים ושימורים', false],
      ['חלב, ביצים וגבינות', true],
    ])
  })
})

describe('groupByRecipe', () => {
  it('puts "כללי" first and keeps recipes in the order they were added', () => {
    const groups = groupByRecipe([
      item('גזר', { recipe_id: 'r2', recipe_title: 'מרק' }),
      item('קמח', { recipe_id: 'r1', recipe_title: 'עוגה' }),
      item('חלב'),
    ])
    expect(groups.map((g) => g.title)).toEqual(['כללי', 'מרק', 'עוגה'])
  })
})
