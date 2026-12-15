import { describe, expect, it, vi } from 'vitest'

vi.mock('../supabase', () => ({ supabase: {} }))
const { extractUrl, shareTokenFromUrl, ImportError, isSiteRefused, linkOnlyDraft } = await import('./import')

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
})

describe('ImportError', () => {
  it('maps codes to Hebrew messages, with a fallback', () => {
    expect(new ImportError('timeout').message).toContain('לא ענה בזמן')
    expect(new ImportError('weird').message).toBe(new ImportError('fetch_failed').message)
  })
})
