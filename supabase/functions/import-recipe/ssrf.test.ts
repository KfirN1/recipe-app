import { describe, expect, it } from 'vitest'
import { checkUrl, isBlockedHost, isBlockedIp, isInstagram, isTikTok, isTikTokShort } from './ssrf.ts'

const reason = (u: string) => {
  const r = checkUrl(u)
  return r.ok ? 'ok' : r.reason
}

describe('checkUrl', () => {
  it('accepts normal http(s) URLs', () => {
    expect(reason('https://www.example.com/recipe?id=1')).toBe('ok')
    expect(reason('http://example.co.il/a')).toBe('ok')
    expect(reason('  https://example.com  ')).toBe('ok')
    expect(reason('https://8.8.8.8/')).toBe('ok')
    expect(reason('https://[2606:4700::1111]/')).toBe('ok')
  })

  it('rejects other protocols and garbage', () => {
    expect(reason('ftp://example.com/')).toBe('bad_protocol')
    expect(reason('file:///etc/passwd')).toBe('bad_protocol')
    expect(reason('javascript:alert(1)')).toBe('bad_protocol')
    expect(reason('data:text/html,hi')).toBe('bad_protocol')
    expect(reason('not a url')).toBe('invalid_url')
    expect(reason('')).toBe('invalid_url')
  })

  it('rejects credentials, odd ports and very long URLs', () => {
    expect(reason('https://user:pw@example.com/')).toBe('credentials')
    expect(reason('https://example.com:8443/')).toBe('bad_port')
    expect(reason('http://example.com:22/')).toBe('bad_port')
    expect(reason('https://example.com:443/')).toBe('ok')
    expect(reason(`https://example.com/${'a'.repeat(2000)}`)).toBe('too_long')
  })

  it('rejects localhost and internal names', () => {
    for (const u of [
      'http://localhost/',
      'http://LOCALHOST:80/',
      'http://localhost./',
      'http://api.localhost/',
      'http://printer.local/',
      'http://metadata.google.internal/',
      'http://intranet/',
    ]) {
      expect(reason(u), u).toBe('blocked_host')
    }
  })

  it('rejects private, loopback and link-local IPv4 literals, in any notation', () => {
    for (const u of [
      'http://127.0.0.1/',
      'http://127.1.2.3/',
      'http://10.0.0.5/',
      'http://172.16.0.1/',
      'http://172.31.255.255/',
      'http://192.168.1.1/',
      'http://169.254.169.254/latest/meta-data/',
      'http://100.64.0.1/',
      'http://0.0.0.0/',
      'http://224.0.0.1/',
      'http://255.255.255.255/',
      'http://2130706433/', // decimal 127.0.0.1
      'http://0x7f000001/', // hex 127.0.0.1
      'http://017700000001/', // octal 127.0.0.1
      'http://127.1/', // short form
    ]) {
      expect(reason(u), u).toBe('blocked_host')
    }
    expect(reason('http://172.32.0.1/')).toBe('ok')
    expect(reason('http://11.0.0.1/')).toBe('ok')
  })

  it('rejects private and loopback IPv6 literals, including IPv4-mapped', () => {
    for (const u of [
      'http://[::1]/',
      'http://[::]/',
      'http://[0:0:0:0:0:0:0:1]/',
      'http://[fe80::1]/',
      'http://[fc00::1]/',
      'http://[fd12:3456::1]/',
      'http://[::ffff:127.0.0.1]/',
      'http://[::ffff:7f00:1]/',
      'http://[::ffff:169.254.169.254]/',
      'http://[64:ff9b::a00:1]/',
      'http://[ff02::1]/',
    ]) {
      expect(reason(u), u).toBe('blocked_host')
    }
    expect(reason('http://[::ffff:8.8.8.8]/')).toBe('ok')
  })

  it('accepts URL objects (for redirect hops)', () => {
    expect(checkUrl(new URL('/next', 'http://127.0.0.1/')).ok).toBe(false)
    expect(checkUrl(new URL('/next', 'https://example.com/a')).ok).toBe(true)
  })
})

describe('isBlockedIp (resolved DNS answers)', () => {
  it('blocks private answers and non-IPs', () => {
    expect(isBlockedIp('10.1.2.3')).toBe(true)
    expect(isBlockedIp('::1')).toBe(true)
    expect(isBlockedIp('fd00::5')).toBe(true)
    expect(isBlockedIp('example.com')).toBe(true)
    expect(isBlockedIp('93.184.216.34')).toBe(false)
    expect(isBlockedIp('2606:2800:220:1:248:1893:25c8:1946')).toBe(false)
  })

  it('treats malformed IPv6 as blocked', () => {
    expect(isBlockedHost('[1:2:3]')).toBe(true)
    expect(isBlockedHost('[1::2::3]')).toBe(true)
  })
})

describe('source detection', () => {
  it('detects TikTok, short links and Instagram', () => {
    expect(isTikTok(new URL('https://www.tiktok.com/@a/video/1'))).toBe(true)
    expect(isTikTok(new URL('https://vm.tiktok.com/ZM123/'))).toBe(true)
    expect(isTikTokShort(new URL('https://vm.tiktok.com/ZM123/'))).toBe(true)
    expect(isTikTokShort(new URL('https://vt.tiktok.com/ZS123/'))).toBe(true)
    expect(isTikTokShort(new URL('https://www.tiktok.com/@a/video/1'))).toBe(false)
    expect(isTikTok(new URL('https://nottiktok.com/'))).toBe(false)
    expect(isTikTok(new URL('https://tiktok.com.evil.example/'))).toBe(false)
    expect(isInstagram(new URL('https://www.instagram.com/reel/abc/'))).toBe(true)
    expect(isInstagram(new URL('https://instagr.am/p/abc/'))).toBe(true)
    expect(isInstagram(new URL('https://instagram.com.evil.example/'))).toBe(false)
  })
})
