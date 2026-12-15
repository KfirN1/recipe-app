// Pure URL/host checks for the import function (no Deno APIs, so vitest can test them).
// Guards against SSRF: the function fetches URLs that users paste, from inside Supabase's network.

export type UrlCheck = { ok: true; url: URL } | { ok: false; reason: string }

const ALLOWED_PORTS = new Set(['', '80', '443'])

/** Parses and validates a user-supplied URL. Re-run it on every redirect hop. */
export function checkUrl(input: string | URL): UrlCheck {
  let url: URL
  try {
    url = typeof input === 'string' ? new URL(input.trim()) : new URL(input.href)
  } catch {
    return { ok: false, reason: 'invalid_url' }
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return { ok: false, reason: 'bad_protocol' }
  if (url.username || url.password) return { ok: false, reason: 'credentials' }
  if (!ALLOWED_PORTS.has(url.port)) return { ok: false, reason: 'bad_port' }
  if (url.href.length > 2000) return { ok: false, reason: 'too_long' }
  if (isBlockedHost(url.hostname)) return { ok: false, reason: 'blocked_host' }
  return { ok: true, url }
}

/**
 * True for hosts we must never fetch: localhost names, single-label (intranet) names,
 * and IP literals in private, loopback, link-local, CGNAT, multicast or reserved ranges.
 * `hostname` is URL.hostname, which the URL parser already normalised (lower case,
 * IPv4 in dotted form even if written as decimal/hex, IPv6 in brackets).
 */
export function isBlockedHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, '')
  if (!host) return true
  if (host.startsWith('[')) return isBlockedIPv6(host.slice(1, -1))
  const v4 = parseIPv4(host)
  if (v4) return isBlockedIPv4(v4)
  if (host === 'localhost' || host.endsWith('.localhost')) return true
  if (host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.lan')) return true
  if (!host.includes('.')) return true // single-label names resolve inside the network
  return false
}

/** Use on resolved addresses (A/AAAA records) too. */
export function isBlockedIp(ip: string): boolean {
  const v4 = parseIPv4(ip)
  if (v4) return isBlockedIPv4(v4)
  if (ip.includes(':')) return isBlockedIPv6(ip.replace(/^\[|\]$/g, ''))
  return true // not an IP at all: refuse
}

function parseIPv4(s: string): number[] | null {
  const m = s.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/)
  if (!m) return null
  const parts = m.slice(1).map(Number)
  return parts.every((n) => n <= 255) ? parts : null
}

function isBlockedIPv4([a, b, c]: number[]): boolean {
  return (
    a === 0 || // "this network"
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) || // CGNAT
    (a === 169 && b === 254) || // link-local, cloud metadata
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0 && (c === 0 || c === 2)) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113) ||
    a >= 224 // multicast, reserved, broadcast
  )
}

/** Expands an IPv6 address to 8 16-bit groups, or null if malformed. */
function parseIPv6(s: string): number[] | null {
  let addr = s.split('%')[0].toLowerCase()
  // trailing embedded IPv4 (e.g. ::ffff:1.2.3.4)
  const v4m = addr.match(/(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/)
  if (v4m) {
    const v4 = parseIPv4(v4m[1])
    if (!v4) return null
    addr = addr.slice(0, -v4m[1].length) + ((v4[0] << 8) | v4[1]).toString(16) + ':' + ((v4[2] << 8) | v4[3]).toString(16)
  }
  const halves = addr.split('::')
  if (halves.length > 2) return null
  const head = halves[0] ? halves[0].split(':') : []
  const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : []
  const missing = 8 - head.length - tail.length
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null
  const groups = [...head, ...Array(halves.length === 2 ? missing : 0).fill('0'), ...tail]
  if (!groups.every((g) => /^[0-9a-f]{1,4}$/.test(g))) return null
  return groups.map((g) => parseInt(g, 16))
}

function isBlockedIPv6(s: string): boolean {
  const g = parseIPv6(s)
  if (!g) return true
  const allZeroTo = (n: number) => g.slice(0, n).every((x) => x === 0)
  if (allZeroTo(7) && (g[7] === 0 || g[7] === 1)) return true // :: and ::1
  // IPv4-mapped ::ffff:a.b.c.d and IPv4-compatible ::a.b.c.d
  if (allZeroTo(5) && (g[5] === 0xffff || g[5] === 0)) {
    return isBlockedIPv4([g[6] >> 8, g[6] & 0xff, g[7] >> 8, g[7] & 0xff])
  }
  if (g[0] === 0x64 && g[1] === 0xff9b) return true // NAT64 can reach IPv4 internals
  if ((g[0] & 0xfe00) === 0xfc00) return true // unique local fc00::/7
  if ((g[0] & 0xffc0) === 0xfe80) return true // link-local fe80::/10
  if ((g[0] & 0xffc0) === 0xfec0) return true // site-local (deprecated)
  if ((g[0] & 0xff00) === 0xff00) return true // multicast
  if (g[0] === 0x2001 && g[1] === 0x0db8) return true // documentation
  return false
}

export const isTikTok = (url: URL) => /(^|\.)tiktok\.com$/i.test(url.hostname)
export const isTikTokShort = (url: URL) => /^(vm|vt)\.tiktok\.com$/i.test(url.hostname)
export const isInstagram = (url: URL) => /(^|\.)instagram\.com$/i.test(url.hostname) || /^instagr\.am$/i.test(url.hostname)
