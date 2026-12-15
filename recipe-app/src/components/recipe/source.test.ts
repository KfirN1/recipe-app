import { describe, expect, it } from 'vitest'
import { inferSourceType, sourceButtonLabel, sourceHost } from './source'

describe('source helpers', () => {
  it('infers the type from the URL', () => {
    expect(inferSourceType('https://vm.tiktok.com/abc')).toBe('tiktok')
    expect(inferSourceType('https://www.instagram.com/reel/abc')).toBe('instagram')
    expect(inferSourceType('https://www.mako.co.il/food')).toBe('website')
    expect(inferSourceType('not a url')).toBe('manual')
    expect(inferSourceType(null)).toBe('manual')
    expect(inferSourceType('https://nottiktok.com/x')).toBe('website')
  })
  it('gives the host without www', () => {
    expect(sourceHost('https://www.ynet.co.il/a?b')).toBe('ynet.co.il')
    expect(sourceHost('')).toBeNull()
  })
  it('labels the button by type', () => {
    expect(sourceButtonLabel('tiktok')).toBe('צפה בסרטון')
    expect(sourceButtonLabel('website')).toBe('למתכון המקורי')
  })
})
