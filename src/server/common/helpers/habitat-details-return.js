import { habitatRowId } from '../../../shared/habitat-row.js'
import { isSafeRelativePath } from './safe-relative-path.js'

// Where a baseline habitat's details page sends Back and Cancel: the page in
// the service the user opened it from. A link to the details page names that
// page in `returnUrl` (detailsReturnHref); a link that does not is covered by
// the referrer, so a page that links to it later needs nothing more.

const SAME_ORIGIN_BASE = 'http://localhost'
const BASELINE_DETAILS_PATH = '/baseline-habitat-details'

/**
 * `returnUrl` as it can be used for Back and Cancel: a path in the service,
 * other than the details page itself, or null.
 *
 * @param {unknown} returnUrl
 * @returns {string | null}
 */
export function safeReturnHref(returnUrl) {
  if (!isSafeRelativePath(returnUrl)) {
    return null
  }
  const { pathname } = new URL(returnUrl, SAME_ORIGIN_BASE)
  return pathname === BASELINE_DETAILS_PATH ? null : returnUrl
}

/**
 * The page the referrer names, when it is one on this site.
 *
 * @param {import('@hapi/hapi').Request} request
 * @returns {string | null}
 */
function refererReturnHref(request) {
  try {
    const referer = new URL(request.headers.referer)
    return referer.host === request.headers.host
      ? safeReturnHref(`${referer.pathname}${referer.search}`)
      : null
  } catch {
    // A missing or malformed referrer leaves the habitat's own list.
    return null
  }
}

/**
 * Where Back and Cancel go on GET: the page `returnUrl` names, else the
 * referrer, else null, for the habitat's own list.
 *
 * @param {import('@hapi/hapi').Request} request
 * @returns {string | null}
 */
export function requestReturnHref(request) {
  return safeReturnHref(request.query.returnUrl) ?? refererReturnHref(request)
}

/**
 * Add `returnUrl` to a link to a details page, so its Back and Cancel come
 * back to the page the link is on.
 *
 * @param {string | null} detailsHref
 * @param {string | null | undefined} returnUrl
 * @returns {string | null}
 */
export function detailsReturnHref(detailsHref, returnUrl) {
  if (!detailsHref || !returnUrl) {
    return detailsHref
  }
  const url = new URL(detailsHref, SAME_ORIGIN_BASE)
  url.searchParams.set('returnUrl', returnUrl)
  return `${url.pathname}${url.search}`
}

/**
 * Whether `href` is the list page `listHref`, whatever its fragment.
 *
 * @param {string | null | undefined} href a path in the service
 * @param {string} listHref
 * @returns {boolean}
 */
export function isListHref(href, listHref) {
  return Boolean(href) && new URL(href, SAME_ORIGIN_BASE).pathname === listHref
}

/**
 * A habitat list, opened at the habitat's row, on the tab that holds it.
 *
 * @param {string} listHref
 * @param {string} featureId
 * @returns {string}
 */
export function habitatRowHref(listHref, featureId) {
  return `${listHref}#${habitatRowId(featureId)}`
}

/**
 * Where a way back from a habitat's details page goes: the habitat's row
 * when `href` is the habitat's own list, else `href` as it is.
 *
 * @param {string | null} href the way back, a path in the service
 * @param {string} listHref the habitat's own list
 * @param {string} featureId
 * @returns {string | null}
 */
export function habitatRowReturnHref(href, listHref, featureId) {
  return isListHref(href, listHref) ? habitatRowHref(listHref, featureId) : href
}
