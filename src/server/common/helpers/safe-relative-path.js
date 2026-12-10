// Whether a URL from a request (a form field, a query parameter or the page's
// own path) is a path in this service, safe to redirect to or link to: never
// another site.

const SAME_ORIGIN_BASE = 'http://localhost'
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

export { isSafeRelativePath }
