import { describe, expect, it } from 'vitest'
import { detectPlatform } from './platform'

const IPHONE_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
const IPHONE_INSTAGRAM =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0.0 (iPhone15,2; iOS 18_1; he_IL; he; scale=3.00; 1179x2556)'
const IPHONE_TIKTOK =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 musical_ly_37.5.0 JsSdk/2.0 NetType/WIFI Channel/App Store ByteLocale/he Region/IL'
const IPHONE_WHATSAPP =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 WhatsApp/24.20.79'
const IPHONE_FACEBOOK =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/480.0.0.0]'
const IPHONE_CHROME =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1'
const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15'
const ANDROID_CHROME =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
const ANDROID_INSTAGRAM =
  'Mozilla/5.0 (Linux; Android 14; SM-S918B Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 Instagram 350.0.0.0 Android'
const ANDROID_WEBVIEW =
  'Mozilla/5.0 (Linux; Android 14; SM-S918B Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36'
const DESKTOP_CHROME =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

describe('detectPlatform', () => {
  it.each([
    [IPHONE_SAFARI, 'ios-safari', undefined],
    [IPHONE_INSTAGRAM, 'ios-inapp', 'Instagram'],
    [IPHONE_TIKTOK, 'ios-inapp', 'TikTok'],
    [IPHONE_WHATSAPP, 'ios-inapp', 'WhatsApp'],
    [IPHONE_FACEBOOK, 'ios-inapp', 'Facebook'],
    [IPHONE_CHROME, 'ios-other', undefined],
    [ANDROID_CHROME, 'android', undefined],
    [ANDROID_INSTAGRAM, 'android-inapp', 'Instagram'],
    [ANDROID_WEBVIEW, 'android-inapp', undefined],
    [DESKTOP_CHROME, 'desktop', undefined],
  ])('%s', (userAgent, platform, app) => {
    expect(detectPlatform({ userAgent })).toEqual(app ? { platform, app } : { platform })
  })

  it('treats a touch Mac as iPad', () => {
    expect(detectPlatform({ userAgent: IPAD, maxTouchPoints: 5 }).platform).toBe('ios-safari')
    expect(detectPlatform({ userAgent: IPAD, maxTouchPoints: 0 }).platform).toBe('desktop')
  })

  it('detects an installed app', () => {
    expect(detectPlatform({ userAgent: IPHONE_SAFARI, iosStandalone: true }).platform).toBe('installed')
    expect(detectPlatform({ userAgent: ANDROID_CHROME, displayStandalone: true }).platform).toBe('installed')
  })
})
