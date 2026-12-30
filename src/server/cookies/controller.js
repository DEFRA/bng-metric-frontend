import Joi from 'joi'

import { config } from '../../config/config.js'
import {
  ANALYTICS_ACCEPTED,
  ANALYTICS_REJECTED,
  COOKIES_PAGE_PATH,
  COOKIE_PREFERENCES_NAME,
  cookiePreferencesValue,
  readCookiePreferences
} from '../common/helpers/cookie-preferences.js'
import {
  isSafeReturnUrl,
  sameHostReferer
} from '../common/helpers/safe-relative-path.js'
import { durationText } from '../common/helpers/duration-text.js'
import { hasFlash } from '../common/helpers/has-flash.js'
import {
  commonErrorText,
  formErrorText
} from '../common/error-text/error-text.js'
import { statusCodes } from '../common/constants.js'
import { pageTextOf } from '../common/page-content/page-content.js'

const cookiesText = pageTextOf('cookies')

const VIEW = 'cookies/index'
const PAGE_TITLE = cookiesText('pageTitle')

// A one-off session message, so the success banner shows once, after a save,
// and not again when the page is reloaded. It carries the page the user was
// looking at, for the banner's link back to it.
const SAVED_FLASH_KEY = 'cookiesPageSaved'

const NO_CHOICE_ERROR = formErrorText('analytics', 'required')

/**
 * The page a link back may go to: one in the service, other than this page.
 *
 * @param {unknown} href
 * @returns {string | null}
 */
function returnUrlOrNull(href) {
  if (!isSafeReturnUrl(href)) {
    return null
  }
  const { pathname } = new URL(href, 'http://localhost')
  return pathname === COOKIES_PAGE_PATH ? null : href
}

/**
 * The page in the service the user came from, as the referrer names it. Null
 * when they opened the cookies page directly, or came from another site.
 *
 * @param {import('@hapi/hapi').Request} request
 * @returns {string | null}
 */
function refererReturnUrl(request) {
  const referer = sameHostReferer(request)
  return referer
    ? returnUrlOrNull(`${referer.pathname}${referer.search}`)
    : null
}

/**
 * Take the confirmation of a save, if any. It is read before it is taken, as
 * yar's flash() gives a visitor without a session one, so a plain visit to
 * the page creates no session.
 *
 * @param {import('@hapi/hapi').Request} request
 * @returns {{ returnUrl: string | null } | null}
 */
function takeSavedConfirmation(request) {
  try {
    if (!hasFlash(request, SAVED_FLASH_KEY)) {
      return null
    }
    const [saved] = request.yar.flash(SAVED_FLASH_KEY)
    return { returnUrl: returnUrlOrNull(saved?.returnUrl) }
  } catch {
    // No session to read, such as when the session cache is not ready.
    return null
  }
}

/**
 * The Yes and No radios, with the saved choice, if any, selected.
 *
 * @param {boolean | null} analytics
 */
function analyticsItems(analytics) {
  return [
    {
      value: ANALYTICS_ACCEPTED,
      text: cookiesText('yes'),
      checked: analytics === true
    },
    {
      value: ANALYTICS_REJECTED,
      text: cookiesText('no'),
      checked: analytics === false
    }
  ]
}

function renderCookiesPage(h, { analytics, returnUrl, saved, error }) {
  return h.view(VIEW, {
    pageTitle: error ? `Error: ${PAGE_TITLE}` : PAGE_TITLE,
    analyticsItems: analyticsItems(analytics),
    returnUrl,
    saved,
    error,
    errorSummaryTitle: commonErrorText('summaryTitle'),
    sessionCookieName: config.get('session.cache.name'),
    sessionCookieExpiry: durationText(config.get('session.ttlSeconds'))
  })
}

export const cookiesGetController = {
  handler(request, h) {
    const saved = takeSavedConfirmation(request)
    return renderCookiesPage(h, {
      analytics: readCookiePreferences(request).analytics,
      returnUrl: saved ? saved.returnUrl : refererReturnUrl(request),
      saved: saved !== null
    })
  }
}

export const cookiesPostController = {
  options: {
    validate: {
      payload: Joi.object({
        crumb: Joi.string(),
        analytics: Joi.string()
          .valid(ANALYTICS_ACCEPTED, ANALYTICS_REJECTED)
          .required(),
        // Not validated here: a return URL that is unsafe or too long only
        // loses the link back, through returnUrlOrNull, and never fails the
        // save, so the only failure left is the choice itself.
        returnUrl: Joi.any()
      }).unknown(true),
      // Neither Yes nor No: the page again, with the error, saving nothing.
      failAction(request, h) {
        const payload = request.payload ?? {}
        return renderCookiesPage(h, {
          analytics: readCookiePreferences(request).analytics,
          returnUrl: returnUrlOrNull(payload.returnUrl),
          saved: false,
          error: NO_CHOICE_ERROR
        })
          .code(statusCodes.badRequest)
          .takeover()
      }
    }
  },
  handler(request, h) {
    const { analytics, returnUrl } = request.payload
    h.state(
      COOKIE_PREFERENCES_NAME,
      cookiePreferencesValue(analytics === ANALYTICS_ACCEPTED)
    )
    request.yar.flash(SAVED_FLASH_KEY, {
      returnUrl: returnUrlOrNull(returnUrl)
    })
    return h.redirect(COOKIES_PAGE_PATH)
  }
}
