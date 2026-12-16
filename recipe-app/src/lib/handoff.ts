// iPhone never opens a link in a home-screen app, and Safari and the app keep separate data
// (each is its own anonymous user). So a shared link opened in Safari hands over through the
// clipboard: Safari copies the link, the app pastes it (one tap) and carries on.

function isIos(): boolean {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

const standalone = () => (navigator as Navigator & { standalone?: boolean }).standalone === true

/** iPhone/iPad Safari outside the installed app. */
export const isIosBrowserTab = () => isIos() && !standalone()

/** The installed home-screen app on iPhone/iPad. */
export const isIosApp = () => isIos() && standalone()

/** Copies the page's link for the app. False when the clipboard refused. */
export async function copyLinkForApp(): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(location.href)
    return true
  } catch {
    return false
  }
}
