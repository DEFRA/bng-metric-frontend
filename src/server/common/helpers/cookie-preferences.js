import { config } from '../../../config/config.js'

// The user's cookie choice (BMD-568). Essential cookies (session, crumb and
// this one) are always set; this cookie records only whether analytics
// cookies are accepted, and for which cookie policy version.

export const COOKIE_PREFERENCES_NAME = 'cookie_preferences'

// Increase this when the service's use of non-essential cookies changes in a
// meaningful way, such as a new type of non-essential cookie or existing data
// used differently. A choice saved for an older version counts as no choice,
// so the banner asks again. Changes to essential cookies alone do not need a
// new version.
// https://design-system.service.gov.uk/patterns/cookies-page/#keeping-your-cookies-page-up-to-date-and-asking-for-new-consent
export const COOKIE_POLICY_VERSION = 1

export const COOKIES_PAGE_PATH = '/cookies'

const DAYS_IN_A_YEAR = 365
const HOURS_IN_A_DAY = 24
const MS_IN_AN_HOUR = 3_600_000
const ONE_YEAR_MS = DAYS_IN_A_YEAR * HOURS_IN_A_DAY * MS_IN_AN_HOUR

export const ANALYTICS_ACCEPTED = 'yes'
export const ANALYTICS_REJECTED = 'no'

/**
 * The cookie's settings (BR3). No domain, so it is tied to the service's own
 * host; HttpOnly, so only the server reads it; Secure wherever the session
 * cookie is, which is production by default. The `form` encoding keeps the
 * value readable, `analytics=yes&version=1`, so a tester can edit the version.
 *
 * @type {import('@hapi/hapi').ServerStateCookieOptions}
 */
export const cookiePreferencesStateOptions = {
  encoding: 'form',
  ttl: ONE_YEAR_MS,
  path: '/',
  isHttpOnly: true,
  isSecure: config.get('session.cookie.secure'),
  isSameSite: 'Lax',
  clearInvalid: true,
  ignoreErrors: true
}

/**
 * The value to save for a choice, with the current cookie policy version.
 *
 * @param {boolean} analyticsAccepted
 */
export function cookiePreferencesValue(analyticsAccepted) {
  return {
    analytics: analyticsAccepted ? ANALYTICS_ACCEPTED : ANALYTICS_REJECTED,
    version: String(COOKIE_POLICY_VERSION)
  }
}

/**
 * The user's saved cookie choice. `analytics` is null when there is no
 * choice: no cookie, one the service cannot read, or one for another cookie
 * policy version, which `isStale` marks so it can be cleared.
 *
 * @param {import('@hapi/hapi').Request | undefined} request
 * @returns {{ analytics: boolean | null, isStale: boolean }}
 */
export function readCookiePreferences(request) {
  const saved = request?.state?.[COOKIE_PREFERENCES_NAME]
  if (!saved || typeof saved !== 'object') {
    return { analytics: null, isStale: false }
  }
  if (saved.version !== String(COOKIE_POLICY_VERSION)) {
    return { analytics: null, isStale: true }
  }
  if (saved.analytics === ANALYTICS_ACCEPTED) {
    return { analytics: true, isStale: false }
  }
  if (saved.analytics === ANALYTICS_REJECTED) {
    return { analytics: false, isStale: false }
  }
  return { analytics: null, isStale: true }
}

/**
 * Whether the user has accepted analytics cookies for the current cookie
 * policy version.
 *
 * @param {import('@hapi/hapi').Request | undefined} request
 */
export function areAnalyticsCookiesAccepted(request) {
  return readCookiePreferences(request).analytics === true
}
