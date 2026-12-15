// Which install instructions to show. Pure: tested in platform.test.ts.

export type Platform =
  | 'installed' // already running from the home screen
  | 'ios-safari'
  | 'ios-inapp' // WhatsApp / Instagram / TikTok / Facebook browser inside the app: open in Safari first
  | 'ios-other' // Chrome, Firefox, Edge on iPhone
  | 'android'
  | 'android-inapp'
  | 'desktop'

export interface PlatformInfo {
  platform: Platform
  /** name of the in-app browser, when known */
  app?: string
}

export interface PlatformInput {
  userAgent: string
  /** navigator.maxTouchPoints: iPadOS reports a Mac user agent */
  maxTouchPoints?: number
  /** matchMedia('(display-mode: standalone)').matches */
  displayStandalone?: boolean
  /** navigator.standalone (iOS Safari only) */
  iosStandalone?: boolean
}

const IN_APP: [RegExp, string][] = [
  [/Instagram/i, 'Instagram'],
  [/musical_ly|TikTok|BytedanceWebview|trill/i, 'TikTok'],
  [/WhatsApp/i, 'WhatsApp'],
  [/FBAN|FBAV|FB_IAB|FBIOS/i, 'Facebook'],
  [/Messenger/i, 'Messenger'],
  [/Snapchat/i, 'Snapchat'],
  [/Line\//i, 'LINE'],
  [/Twitter/i, 'X'],
  [/LinkedInApp/i, 'LinkedIn'],
  [/Telegram/i, 'Telegram'],
  [/\bGSA\//, 'Google'],
]

export function detectPlatform({ userAgent: ua, maxTouchPoints = 0, displayStandalone, iosStandalone }: PlatformInput): PlatformInfo {
  if (displayStandalone || iosStandalone) return { platform: 'installed' }

  const ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && maxTouchPoints > 1)
  const android = /Android/i.test(ua)
  const app = IN_APP.find(([re]) => re.test(ua))?.[1]

  if (ios) {
    if (app) return { platform: 'ios-inapp', app }
    if (/CriOS|FxiOS|EdgiOS|OPiOS|YaBrowser|DuckDuckGo/i.test(ua)) return { platform: 'ios-other' }
    return { platform: 'ios-safari' }
  }
  if (android) {
    // Android WebViews mark themselves with "; wv)".
    if (app || /;\s*wv\)/.test(ua)) return { platform: 'android-inapp', app }
    return { platform: 'android' }
  }
  return { platform: 'desktop' }
}

export const isIos = (p: Platform) => p.startsWith('ios')
export const isAndroid = (p: Platform) => p.startsWith('android')
