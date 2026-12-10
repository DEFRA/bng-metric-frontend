// The cookie banner (BMD-568). Without JavaScript, Accept and Reject post the
// choice and the page reloads with the confirmation; Hide reloads it without.
// With it, the choice is saved without leaving the page, so nothing typed into
// the page is lost; the confirmation shows in place of the question; focus
// moves to it, as GOV.UK asks; Reject removes any Google Analytics cookies;
// and Hide removes the banner in place.

const ANALYTICS_ACCEPTED = 'yes'
// Google Analytics cookies: any named or prefixed _ga or _gid (BMD-568 BR5).
const ANALYTICS_COOKIE = /^(_ga|_gid)/
const EXPIRED = '=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/'

/**
 * Show the confirmation for the choice in place of the question, and move
 * focus to it.
 *
 * @param {HTMLElement} banner
 * @param {string} analytics
 */
function showConfirmation(banner, analytics) {
  const choice = analytics === ANALYTICS_ACCEPTED ? 'accepted' : 'rejected'
  const question = banner.querySelector('[data-cookie-banner-question]')
  const confirmation = banner.querySelector(
    `[data-cookie-banner-confirmation="${choice}"]`
  )
  if (question) {
    question.hidden = true
  }
  confirmation.hidden = false
  confirmation.focus()
}

/**
 * Tell Google Tag Manager, if it is on the page, that analytics cookies are
 * now allowed, so analytics starts without waiting for the next page.
 */
function grantAnalyticsConsent() {
  window.gtag?.('consent', 'update', { analytics_storage: 'granted' })
}

/**
 * Remove any Google Analytics cookies, on the host and each parent domain, as
 * the page does when it loads without analytics cookies accepted
 * (googleAnalyticsCookieClearScript), since a choice saved here does not
 * reload the page.
 */
export function removeAnalyticsCookies() {
  const domains = window.location.hostname
    .split('.')
    .map((_, i, labels) => labels.slice(i).join('.'))
    .slice(0, -1)
  const names = document.cookie
    .split(';')
    .map((cookie) => cookie.split('=')[0].trim())
    .filter((name) => ANALYTICS_COOKIE.test(name))
  for (const name of names) {
    document.cookie = `${name}${EXPIRED}`
    for (const domain of domains) {
      document.cookie = `${name}${EXPIRED};domain=.${domain}`
    }
  }
}

/**
 * Post the form as it would be without JavaScript: the page reloads with the
 * confirmation.
 *
 * @param {HTMLFormElement} form
 * @param {string} analytics
 */
function postChoiceWithoutScript(form, analytics) {
  const choice = document.createElement('input')
  choice.type = 'hidden'
  choice.name = 'analytics'
  choice.value = analytics
  form.append(choice)
  form.submit()
}

/**
 * Save the choice without leaving the page, then confirm it. Rejects if the
 * choice was not saved.
 *
 * @param {HTMLFormElement} form
 * @param {HTMLElement} banner
 * @param {string} analytics
 */
async function saveChoice(form, banner, analytics) {
  const body = new URLSearchParams(new FormData(form))
  body.set('analytics', analytics)
  const response = await fetch(form.action, {
    method: 'POST',
    body,
    credentials: 'same-origin',
    headers: { Accept: 'application/json' }
  })
  if (!response.ok) {
    throw new Error(`Cookie choice not saved: ${response.status}`)
  }
  showConfirmation(banner, analytics)
  if (analytics === ANALYTICS_ACCEPTED) {
    grantAnalyticsConsent()
  } else {
    removeAnalyticsCookies()
  }
}

export function initCookieBanner(root = document) {
  const banner = root.querySelector('[data-cookie-banner]')
  if (!banner) {
    return
  }

  for (const hide of banner.querySelectorAll('[data-cookie-banner-hide]')) {
    hide.addEventListener('click', (event) => {
      event.preventDefault()
      banner.hidden = true
    })
  }

  // One choice at a time: a second click while the first saves is ignored,
  // so the saved choice, the confirmation and GTM's consent always agree.
  // The question is gone once the choice is saved.
  let saving = false
  const form = root.querySelector('[data-cookie-banner-form]')
  form?.addEventListener('submit', (event) => {
    const analytics = event.submitter?.value
    if (event.submitter?.name !== 'analytics' || !analytics) {
      return
    }
    event.preventDefault()
    if (saving) {
      return
    }
    saving = true
    // If it cannot be saved here, post it as without JavaScript.
    saveChoice(form, banner, analytics).catch(() =>
      postChoiceWithoutScript(form, analytics)
    )
  })

  banner
    .querySelector('[data-cookie-banner-confirmation]:not([hidden])')
    ?.focus()
}
