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

      // Only a page takes the confirmation, so a redirect on the way to one
      // leaves it for that page.
      server.ext('onPostHandler', (request, h) => {
        if (request.response?.variety === 'view') {
          takeCookieBannerConfirmation(request)
        }
        return h.continue
      })

      // On a page load only, so a POST saving a new choice keeps it.
      server.ext('onPreResponse', (request, h) => {
        if (
          request.method === 'get' &&
          readCookiePreferences(request).isStale
        ) {
          h.unstate(COOKIE_PREFERENCES_NAME, { path: '/' })
        }
        return h.continue
      })
    }
  }
}
