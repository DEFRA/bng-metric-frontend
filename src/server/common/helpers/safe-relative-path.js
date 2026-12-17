// Whether a URL from a request (a form field, a query parameter or the page's
// own path) is a path in this service, safe to redirect to or link to: never
// another site.

const SAME_ORIGIN_BASE = 'http://localhost'
// The longest page a form may name to return to. A longer one is dropped, as
// if no page were named, so it never stops the form being saved.
const MAX_RETURN_URL_LENGTH = 2048
// Browsers strip tabs and newlines from URLs, so `/\t/evil.example` becomes
// the protocol-relative `//evil.example`. Reject every C0 control and DEL.
const LAST_C0_CONTROL_CODE = 0x1f
const DELETE_CODE = 0x7f

function hasControlCharacter(path) {
  return [...path].some((character) => {
    const code = character.codePointAt(0)
    return code <= LAST_C0_CONTROL_CODE || code === DELETE_CODE
  })
}

function resolvesToSameOrigin(path) {
  try {
    return new URL(path, SAME_ORIGIN_BASE).origin === SAME_ORIGIN_BASE
  } catch {
    return false
  }
}

function isSafeRelativePath(path) {
  return (
    typeof path === 'string' &&
    path.startsWith('/') &&
    !path.startsWith('//') &&
    !path.includes('\\') &&
    !hasControlCharacter(path) &&
    resolvesToSameOrigin(path)
  )
}

/**
 * Whether a form may return to this page: a path in this service, no longer
 * than a return URL may be.
 *
 * @param {unknown} path
 * @returns {path is string}
 */
function isSafeReturnUrl(path) {
  return isSafeRelativePath(path) && path.length <= MAX_RETURN_URL_LENGTH
}

/**
 * The page the referrer names, as a URL, when it is on the same host as the
 * request. Null with no referrer, one on another site or one that is not a
 * URL. Its path still needs checking before it is used.
 *
 * @param {import('@hapi/hapi').Request} request
 * @returns {URL | null}
 */
function sameHostReferer(request) {
  try {
    const referer = new URL(request.headers.referer)
    return referer.host === request.headers.host ? referer : null
  } catch {
    // No referrer, or one that is not a URL.
    return null
  }
}

export {
  MAX_RETURN_URL_LENGTH,
  isSafeRelativePath,
  isSafeReturnUrl,
  sameHostReferer
}
