import {
  COOKIES_PAGE_PATH,
  readCookiePreferences
} from './cookie-preferences.js'

// The GOV.UK cookie banner (BMD-568): the question until the user makes a
// cookie choice, then, on the next page only, the confirmation of it.

export const COOKIE_BANNER_PATH = '/cookies/banner'

// A one-off session message, so the confirmation shows once, after the choice,
// and not again when the page is reloaded.
export const COOKIE_BANNER_FLASH_KEY = 'cookieBannerConfirmation'

// Where the taken flash waits for the page to render.
const CONFIRMED = 'cookieBannerConfirmed'

/**
 * Take the confirmation flash, if any, for the page being rendered, so it
 * shows once. This has to run before the session is saved, in onPreResponse,
 * and so before the page itself renders.
 *
 * @param {import('@hapi/hapi').Request} request
 */
export function takeCookieBannerConfirmation(request) {
  try {
    request.app[CONFIRMED] =
      request.yar?.flash(COOKIE_BANNER_FLASH_KEY)?.length > 0
  } catch {
    // No session to read, such as when the session cache is not ready: the
    // banner shows as if there were no confirmation.
    request.app[CONFIRMED] = false
  }
}

/**
 * The page the banner is on, for its form to return to and its Hide link to
 * reload. A page rendered from a POST returns to its path.
 *
 * @param {import('@hapi/hapi').Request} request
 */
function currentPageHref(request) {
  return request.method === 'get'
    ? `${request.url.pathname}${request.url.search}`
    : request.path
}

/**
 * @param {import('@hapi/hapi').Request | undefined} request
 * @returns {{ question: boolean, confirmation: 'accepted' | 'rejected' | null, returnUrl?: string }}
 */
export function buildCookieBanner(request) {
  if (!request?.url || request.path === COOKIES_PAGE_PATH) {
    return { question: false, confirmation: null }
  }

  const { analytics } = readCookiePreferences(request)
  const confirmed = request.app?.[CONFIRMED] === true
  const returnUrl = currentPageHref(request)

  if (analytics === null) {
    return { question: true, confirmation: null, returnUrl }
  }
  if (confirmed) {
    return {
      question: false,
      confirmation: analytics ? 'accepted' : 'rejected',
      returnUrl
    }
  }
  return { question: false, confirmation: null }
}
