import Joi from 'joi'

import {
  ANALYTICS_ACCEPTED,
  ANALYTICS_REJECTED,
  COOKIE_PREFERENCES_NAME,
  cookiePreferencesValue
} from '../common/helpers/cookie-preferences.js'
import { COOKIE_BANNER_FLASH_KEY } from '../common/helpers/cookie-banner.js'
import { isSafeRelativePath } from '../common/helpers/upload-file-navigation.js'

// Where the banner's form returns to when it names no page in the service.
const FALLBACK_RETURN_URL = '/'
const MAX_RETURN_URL_LENGTH = 2048

/**
 * Saves the choice made on the cookie banner, Accept or Reject analytics
 * cookies (BMD-568 AC4, AC5), and returns to the page it was made on, which
 * shows the confirmation once.
 */
export const cookieBannerController = {
  options: {
    validate: {
      payload: Joi.object({
        crumb: Joi.string(),
        analytics: Joi.string()
          .valid(ANALYTICS_ACCEPTED, ANALYTICS_REJECTED)
          .required(),
        returnUrl: Joi.string().allow('').max(MAX_RETURN_URL_LENGTH)
      }),
      // A choice that is neither Accept nor Reject saves nothing: back to
      // the page, which still asks.
      failAction(request, h) {
        return h.redirect(returnUrlOf(request.payload)).takeover()
      }
    }
  },
  handler(request, h) {
    const analyticsAccepted = request.payload.analytics === ANALYTICS_ACCEPTED
    h.state(COOKIE_PREFERENCES_NAME, cookiePreferencesValue(analyticsAccepted))
    request.yar.flash(COOKIE_BANNER_FLASH_KEY, request.payload.analytics)
    return h.redirect(returnUrlOf(request.payload))
  }
}

/**
 * The page the form names, if it is one in the service.
 *
 * @param {unknown} payload
 */
function returnUrlOf(payload) {
  const returnUrl = /** @type {{ returnUrl?: unknown } | null} */ (payload)
    ?.returnUrl
  return isSafeRelativePath(returnUrl) ? returnUrl : FALLBACK_RETURN_URL
}
