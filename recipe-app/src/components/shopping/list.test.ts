import { describe, expect, it } from 'vitest'
import type { ShoppingItemWithRecipe } from '../../lib/api/shopping'
import { buildShareText, groupItems, sortItems, splitInput } from './list'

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
    created_at: `2026-12-15T10:00:${String(n).padStart(2, '0')}Z`,
    ...opts,
  }
}

describe('sortItems', () => {
  it('sinks checked items and keeps creation order', () => {
    const a = item('a', { checked: true })
    const b = item('b')
    const c = item('c')
    expect(sortItems([c, a, b]).map((i) => i.text)).toEqual(['b', 'c', 'a'])
  })
})

describe('groupItems', () => {
  it('groups by recipe with "כללי" first', () => {
    const cake1 = item('קמח', { recipe_id: 'r1', recipe_title: 'עוגה' })
    const milk = item('חלב')
    const soup1 = item('גזר', { recipe_id: 'r2', recipe_title: 'מרק' })
    const cake2 = item('ביצים', { recipe_id: 'r1', recipe_title: 'עוגה' })
    const groups = groupItems([soup1, cake2, milk, cake1])
    expect(groups.map((g) => g.title)).toEqual(['כללי', 'עוגה', 'מרק'])
    expect(groups[1].items.map((i) => i.text)).toEqual(['קמח', 'ביצים'])
  })

  it('moves fully checked groups to the bottom', () => {
    const groups = groupItems([
      item('קמח', { recipe_id: 'r1', recipe_title: 'עוגה', checked: true }),
      item('חלב', { checked: true }),
      item('גזר', { recipe_id: 'r2', recipe_title: 'מרק' }),
    ])
    expect(groups.map((g) => [g.title, g.done])).toEqual([
      ['מרק', false],
      ['כללי', true],
      ['עוגה', true],
    ])
  })

  it('names a group with a missing title', () => {
    expect(groupItems([item('x', { recipe_id: 'r9', recipe_title: null })])[0].title).toBe('מתכון')
  })

  it('handles an empty list', () => {
    expect(groupItems([])).toEqual([])
  })
})

describe('buildShareText', () => {
  it('lists only unchecked items, grouped', () => {
    const text = buildShareText([
      item('חלב'),
      item('קמח', { recipe_id: 'r1', recipe_title: 'עוגה' }),
      item('סוכר', { recipe_id: 'r1', recipe_title: 'עוגה', checked: true }),
    ])
    expect(text).toBe('🛒 רשימת קניות\n\nכללי:\n• חלב\n\nעוגה:\n• קמח')
  })

  it('skips the heading when everything is general', () => {
    expect(buildShareText([item('חלב'), item('לחם')])).toBe('🛒 רשימת קניות\n\n• חלב\n• לחם')
  })

  it('is empty when nothing is left', () => {
    expect(buildShareText([item('חלב', { checked: true })])).toBe('')
  })
})

describe('splitInput', () => {
  it('splits pasted lines and strips bullets', () => {
    expect(splitInput('• חלב\n- לחם\n\n1. ביצים\n  גבינה  ')).toEqual(['חלב', 'לחם', 'ביצים', 'גבינה'])
  })
})
