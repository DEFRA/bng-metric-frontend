// The cookie banner's confirmation (BMD-568). Without JavaScript it shows
// after the page reloads and Hide reloads the page without it; with it, focus
// moves to the confirmation, as GOV.UK asks, and Hide removes it in place.

export function initCookieBanner(root = document) {
  const banner = root.querySelector('[data-cookie-banner]')
  const confirmation = banner?.querySelector(
    '[data-cookie-banner-confirmation]'
  )
  if (!confirmation) {
    return
  }

  confirmation.focus()

  banner
    .querySelector('[data-cookie-banner-hide]')
    ?.addEventListener('click', (event) => {
      event.preventDefault()
      banner.hidden = true
    })
}
