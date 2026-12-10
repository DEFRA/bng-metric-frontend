import { cookieBannerController } from './controller.js'
import {
  COOKIE_PREFERENCES_NAME,
  cookiePreferencesStateOptions,
  readCookiePreferences
} from '../common/helpers/cookie-preferences.js'
import {
  COOKIE_BANNER_PATH,
  takeCookieBannerConfirmation
} from '../common/helpers/cookie-banner.js'

// @hapi/yar, which saves the session in its own onPreResponse.
const SESSION_PLUGIN = '@hapi/yar'

/**
 * Whether the response is a page, which shows the confirmation, rather than
 * a redirect on the way to one, which leaves it for that page. An error
 * becomes the error page later in onPreResponse (catchAll), unless the
 * session has expired, which redirects to sign in again.
 *
 * @param {import('@hapi/hapi').Request['response']} response
 */
function rendersPage(response) {
  if (response && 'isBoom' in response && response.isBoom) {
    return !response.data?.sessionExpired
  }
  return response?.variety === 'view'
}

/**
 * The cookie banner (BMD-568): the cookie preference cookie, the banner's
 * Accept and Reject, and clearing a choice saved for an older cookie policy
 * version, which then counts as no choice (AC9).
 *
 * @openapi
 * /cookies/banner:
 *   post:
 *     tags:
 *       - Pages
 *     summary: Save the analytics cookie choice made on the cookie banner
 *     responses:
 *       200:
 *         description: Saved by the banner's script, which asks for JSON
 *       302:
 *         description: Returns to the page the choice was made on
 */
export const cookieBanner = {
  plugin: {
    name: 'cookie-banner',
    register(server) {
      server.state(COOKIE_PREFERENCES_NAME, cookiePreferencesStateOptions)

      server.route({
        method: 'POST',
        path: COOKIE_BANNER_PATH,
        ...cookieBannerController
      })

      server.ext(
        'onPreResponse',
        (request, h) => {
          if (rendersPage(request.response)) {
            takeCookieBannerConfirmation(request)
          }
          // On a page load only, so a POST saving a new choice keeps it.
          if (
            request.method === 'get' &&
            readCookiePreferences(request).isStale
          ) {
            h.unstate(COOKIE_PREFERENCES_NAME, { path: '/' })
          }
          return h.continue
        },
        // Before the session is saved, so taking the confirmation removes it.
        { before: [SESSION_PLUGIN] }
      )
    }
  }
}
