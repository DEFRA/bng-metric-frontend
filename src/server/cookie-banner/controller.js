import Joi from 'joi'

import {
  ANALYTICS_ACCEPTED,
  ANALYTICS_REJECTED,
  COOKIE_PREFERENCES_NAME,
  cookiePreferencesValue
} from '../common/helpers/cookie-preferences.js'
import { COOKIE_BANNER_FLASH_KEY } from '../common/helpers/cookie-banner.js'
import { isSafeReturnUrl } from '../common/helpers/safe-relative-path.js'
import { statusCodes } from '../common/constants.js'

// Where the banner's form returns to when it names no page in the service.
const FALLBACK_RETURN_URL = '/'

/**
 * Whether the banner's script saved the choice (cookie-banner.js), which
 * stays on the page and so wants no redirect.
 *
 * @param {import('@hapi/hapi').Request} request
 */
function isSavedByScript(request) {
  return request.headers.accept === 'application/json'
}

/**
 * Saves the choice made on the cookie banner, Accept or Reject analytics
 * cookies (BMD-568 AC4, AC5), and returns to the page it was made on, which
 * shows the confirmation once. The banner's script saves it without leaving
 * the page, so anything typed into the page is kept, and shows the
 * confirmation itself.
 */
export const cookieBannerController = {
  options: {
    validate: {
      payload: Joi.object({
        crumb: Joi.string(),
        analytics: Joi.string()
          .valid(ANALYTICS_ACCEPTED, ANALYTICS_REJECTED)
          .required(),
        // Not validated here: a return URL that is unsafe or too long only
        // returns to the home page, through returnUrlOf, and never stops the
        // choice being saved.
        returnUrl: Joi.any()
      }).unknown(true),
      // A choice that is neither Accept nor Reject saves nothing: back to
      // the page, which still asks.
      failAction(request, h) {
        if (isSavedByScript(request)) {
          return h
            .response({ saved: false })
            .code(statusCodes.badRequest)
            .takeover()
        }
        return h.redirect(returnUrlOf(request.payload)).takeover()
      }
    }
  },
  handler(request, h) {
    const analyticsAccepted = request.payload.analytics === ANALYTICS_ACCEPTED
    h.state(COOKIE_PREFERENCES_NAME, cookiePreferencesValue(analyticsAccepted))
    if (isSavedByScript(request)) {
      return h.response({ saved: true, analytics: request.payload.analytics })
    }
    request.yar.flash(COOKIE_BANNER_FLASH_KEY, request.payload.analytics)
    return h.redirect(returnUrlOf(request.payload))
  }
}

/**
 * The page the form names, if it is one in the service the form may return
 * to.
 *
 * @param {unknown} payload
 */
function returnUrlOf(payload) {
  const returnUrl = /** @type {{ returnUrl?: unknown } | null} */ (payload)
    ?.returnUrl
  return isSafeReturnUrl(returnUrl) ? returnUrl : FALLBACK_RETURN_URL
}
