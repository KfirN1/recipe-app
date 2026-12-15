// A recipe as plain text for WhatsApp ("שליחה כטקסט"). Pure: tested in recipeText.test.ts.
import { isSectionRow } from './api/shopping'
import { normalizeIngredient } from './ingredients'
import type { Recipe } from './types'

type TextRecipe = Pick<Recipe, 'title' | 'ingredients' | 'steps' | 'servings' | 'prep_minutes' | 'cook_minutes' | 'source_url'>

export function buildRecipeText(r: TextRecipe): string {
  const parts: string[] = [`🍽️ ${r.title.trim()}`]
  const meta = [
    r.servings ? `${r.servings} מנות` : '',
    r.prep_minutes ? `הכנה ${r.prep_minutes} דק׳` : '',
    r.cook_minutes ? `בישול ${r.cook_minutes} דק׳` : '',
  ].filter(Boolean)
  if (meta.length) parts.push(meta.join(' · '))
  if (r.ingredients.length) {
    const lines = r.ingredients.map((raw) => {
      if (isSectionRow(raw)) return `\n${raw.name.trim()}`
      const i = normalizeIngredient(raw)
      return `• ${i.amount ? `${i.amount} ` : ''}${i.name}`
    })
    parts.push(`מצרכים:\n${lines.join('\n').trim()}`)
  }
  const steps = r.steps.map((s) => s.trim()).filter(Boolean)
  if (steps.length) parts.push(`אופן ההכנה:\n${steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}`)
  if (r.source_url) parts.push(`מקור: ${r.source_url}`)
  return parts.join('\n\n')
}
