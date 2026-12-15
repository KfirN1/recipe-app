import { describe, expect, it, vi } from 'vitest'

vi.mock('../supabase', () => ({ supabase: {} }))
const { extractUrl, shareTokenFromUrl, ImportError } = await import('./import')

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
