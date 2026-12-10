import {
  COOKIES_PAGE_PATH,
  readCookiePreferences
} from './cookie-preferences.js'
import { isSafeRelativePath } from './safe-relative-path.js'

// The GOV.UK cookie banner (BMD-568): the question until the user makes a
// cookie choice, then, on the next page only, the confirmation of it.

export const COOKIE_BANNER_PATH = '/cookies/banner'

// Where the banner returns to from a page whose own path is not safe to link.
const HOME_PAGE_PATH = '/'

// A one-off session message, so the confirmation shows once, after the choice,
// and not again when the page is reloaded.
export const COOKIE_BANNER_FLASH_KEY = 'cookieBannerConfirmation'

// Where the taken flash waits for the page to render.
const CONFIRMED = 'cookieBannerConfirmed'

/**
 * Whether the session holds a confirmation, read without changing it:
 * yar's flash() marks the session modified, and so saves it, and gives a
 * visitor without one a session cookie, even when there is no message.
 *
 * @param {import('@hapi/hapi').Request} request
 */
function hasConfirmation(request) {
  // yar keeps flash messages in the session under _flash.
  return request.yar?.get('_flash')?.[COOKIE_BANNER_FLASH_KEY]?.length > 0
}

/**
 * Take the confirmation flash, if any, for the page being rendered, so it
 * shows once. This has to run before the session is saved, in onPreResponse,
 * and so before the page itself renders. Only a saved choice can have a
 * confirmation, so without one the session is not read.
 *
 * @param {import('@hapi/hapi').Request} request
 */
export function takeCookieBannerConfirmation(request) {
  try {
    request.app[CONFIRMED] =
      readCookiePreferences(request).analytics !== null &&
      hasConfirmation(request) &&
      request.yar.flash(COOKIE_BANNER_FLASH_KEY).length > 0
  } catch {
    // No session to read, such as when the session cache is not ready: the
    // banner shows as if there were no confirmation.
    request.app[CONFIRMED] = false
  }
}

/**
 * The page the banner is on, for its form to return to and its Hide link to
 * reload. A page rendered from a POST returns to its path. A path that would
 * leave the service, such as `//other.example/`, returns to the home page.
 *
 * @param {import('@hapi/hapi').Request} request
 */
function currentPageHref(request) {
  const href =
    request.method === 'get'
      ? `${request.url.pathname}${request.url.search}`
      : request.path
  return isSafeRelativePath(href) ? href : HOME_PAGE_PATH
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
