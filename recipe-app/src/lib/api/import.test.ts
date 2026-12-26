import { describe, expect, it, vi } from 'vitest'

vi.mock('../supabase', () => ({ supabase: {} }))
const { extractUrl, shareTokenFromUrl, listShareTokenFromUrl, ImportError, isSiteRefused, linkOnlyDraft, importFromText, foundNoRecipe, draftFromService } = await import('./import')

describe('link-only fallback', () => {
  it('treats a site that refuses our server as a link-only save', () => {
    for (const code of ['fetch_failed', 'timeout', 'too_large', 'too_many_redirects']) expect(isSiteRefused(new ImportError(code))).toBe(true)
  })
  it('still shows an error for dead, invalid or blocked links and network problems', () => {
    for (const code of ['not_found', 'invalid_url', 'blocked_url', 'unauthorized']) expect(isSiteRefused(new ImportError(code))).toBe(false)
    expect(isSiteRefused(new Error('אין חיבור לשרת'))).toBe(false)
  })
  it('builds a draft titled after the site that keeps the link', () => {
    expect(linkOnlyDraft('https://www.allrecipes.com/recipe/10813/x/')).toEqual({
      title: 'מתכון מהאתר allrecipes.com',
      source_type: 'website',
      source_url: 'https://www.allrecipes.com/recipe/10813/x/',
    })
    expect(linkOnlyDraft('https://www.instagram.com/p/abc/').source_type).toBe('instagram')
  })
})

describe('extractUrl', () => {
  it('finds the URL inside shared text', () => {
    expect(extractUrl('Check this out! https://vm.tiktok.com/ZMabc123/ #recipe')).toBe('https://vm.tiktok.com/ZMabc123/')
    expect(extractUrl('מתכון מעולה: https://example.co.il/r?id=5.')).toBe('https://example.co.il/r?id=5')
    expect(extractUrl('(see https://example.com/a)')).toBe('https://example.com/a')
    expect(extractUrl('no link here')).toBeNull()
  })
})

describe('shareTokenFromUrl', () => {
  it('recognises our own share links', () => {
    expect(shareTokenFromUrl('https://kfirn1.github.io/recipe-app/#/s/AbCdEf0123456789_-xyZ')).toBe('AbCdEf0123456789_-xyZ')
    expect(shareTokenFromUrl('https://kfirn1.github.io/recipe-app/#/recipe/123')).toBeNull()
    expect(shareTokenFromUrl('https://example.com/#/s/short')).toBeNull()
  })

  it('tells recipe links from shopping-list links', () => {
    const list = 'https://kfirn1.github.io/recipe-app/#/l/AbCdEf0123456789_-xyZ'
    expect(listShareTokenFromUrl(list)).toBe('AbCdEf0123456789_-xyZ')
    expect(shareTokenFromUrl(list)).toBeNull()
    expect(listShareTokenFromUrl('https://kfirn1.github.io/recipe-app/#/s/AbCdEf0123456789_-xyZ')).toBeNull()
  })
})

describe('ImportError', () => {
  it('maps codes to Hebrew messages, with a fallback', () => {
    expect(new ImportError('timeout').message).toContain('לא ענה בזמן')
    expect(new ImportError('weird').message).toBe(new ImportError('fetch_failed').message)
  })
})

describe('importFromText (pasted caption)', () => {
  const caption = 'פנקייקים 🥞\nמצרכים:\nכוס קמח\n2 ביצים\nאופן הכנה:\n1. מערבבים\n2. מטגנים\n#פנקייק'

  it('builds a manual draft from pasted text', () => {
    expect(importFromText(caption)).toEqual({
      title: 'פנקייקים 🥞',
      source_type: 'manual',
      source_url: '',
      description: null,
      ingredients: [
        { amount: 'כוס', name: 'קמח' },
        { amount: '2', name: 'ביצים' },
      ],
      steps: ['מערבבים', 'מטגנים'],
      servings: null,
      prep_minutes: null,
      cook_minutes: null,
      tags: ['פנקייק'],
      parsed_by: 'rules',
    })
  })

  it('keeps the link, image and a real title of a link import that found no recipe', () => {
    const base = { title: 'מתכון מטיקטוק', source_type: 'tiktok' as const, source_url: 'https://vm.tiktok.com/x/', image_path: 'u/1.jpg', parsed_by: 'none' as const }
    expect(foundNoRecipe(base)).toBe(true)
    const d = importFromText(caption, base)
    expect(d).toMatchObject({ title: 'פנקייקים 🥞', source_type: 'tiktok', source_url: 'https://vm.tiktok.com/x/', image_path: 'u/1.jpg', parsed_by: 'rules' })
    expect(importFromText(caption, { ...base, title: 'הפנקייקים של דנה' }).title).toBe('הפנקייקים של דנה')
  })

  it('throws no_recipe_found for text without a recipe', () => {
    expect(() => importFromText('איזה יום יפה')).toThrow(ImportError)
    try {
      importFromText('איזה יום יפה')
    } catch (e) {
      expect((e as InstanceType<typeof ImportError>).code).toBe('no_recipe_found')
    }
  })
})

describe('draftFromService', () => {
  const link = { title: 'שקשוקה', source_type: 'tiktok', source_url: 'https://www.tiktok.com/@x/video/1', image_path: 'u/1.jpg', parsed_by: 'none' } as const
  it('finds the recipe in a caption and keeps the link, title and image', () => {
    const d = draftFromService({ ...link, caption: 'שקשוקה\nמצרכים:\n4 ביצים\nאופן הכנה:\nמבשלים.' })
    expect(d).toMatchObject({ ...link, ingredients: [{ amount: '4', name: 'ביצים' }], steps: ['מבשלים.'], parsed_by: 'rules' })
    expect(d).not.toHaveProperty('caption')
  })
  it('returns the draft without the caption when there is no recipe in it', () => {
    expect(draftFromService({ ...link, caption: 'איזה יום יפה' })).toEqual(link)
  })
})
