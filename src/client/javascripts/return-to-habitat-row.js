import { HABITAT_ROW_ID_PREFIX } from '../../shared/habitat-row.js'

const HIDDEN_PANEL_CLASS = 'govuk-tabs__panel--hidden'

/**
 * The habitat Ref link the URL fragment names, or null. A fragment that names
 * anything else, such as a tab, is left to the page.
 *
 * @returns {HTMLElement | null}
 */
function habitatRowLink() {
  let id
  try {
    id = decodeURIComponent(window.location.hash.slice(1))
  } catch {
    return null
  }
  return id.startsWith(HABITAT_ROW_ID_PREFIX)
    ? document.getElementById(id)
    : null
}

/**
 * Show the tab whose panel holds `$link`, when that panel is hidden. GOV.UK's
 * Tabs open the tab a fragment names, and a row's fragment names none, so
 * they open the first. Clicking the tab would also change the URL, adding a
 * history entry, so the tab is shown as the Tabs show one themselves.
 *
 * The Tabs' getTab, getCurrentTab, hideTab and showTab are not GOV.UK
 * Frontend's documented API (checked against govuk-frontend 6.6.0). Should a
 * release rename them, the tab is left as it is, and the row is still focused
 * and scrolled to.
 *
 * @param {HTMLElement} $link
 * @param {Array<import('govuk-frontend').Tabs>} tabs
 */
function showTabHolding($link, tabs) {
  const $panel = $link.closest('.govuk-tabs__panel')
  if (!$panel?.classList.contains(HIDDEN_PANEL_CLASS)) {
    return
  }
  const hash = `#${$panel.id}`
  const owner = tabs.find((instance) => instance.getTab?.(hash))
  const $current = owner?.getCurrentTab?.()
  if (!$current || !owner.hideTab || !owner.showTab) {
    return
  }
  owner.hideTab($current)
  owner.showTab(owner.getTab(hash))
}

/**
 * Open a habitat list at the row the URL fragment names, as a habitat's
 * details page links back to it: on the tab that holds the row, scrolled to
 * it (with the room above it the stylesheet gives), and with keyboard focus
 * on its Ref link, so keyboard and screen reader users arrive where sighted
 * users do. Focus is moved without scrolling, so it cannot move the row.
 * A row not on the page leaves the list as it opens, on its first tab.
 *
 * @param {Array<import('govuk-frontend').Tabs>} [tabs] the page's Tabs
 */
export function initReturnToHabitatRow(tabs = []) {
  const $link = habitatRowLink()
  if (!$link) {
    return
  }
  showTabHolding($link, tabs)
  $link.focus({ preventScroll: true })
  $link.scrollIntoView({ block: 'start' })
}
