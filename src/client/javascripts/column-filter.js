// The "Show / hide columns" panel beside a data table (BMD-1253). The server
// hides the columns; this only opens and closes the panel. The stylesheet
// closes it before this runs, so it does not flash open as the page loads.

const OPEN_CLASS = 'app-column-filter--open'

function setOpen(filter, toggle, open) {
  filter.classList.toggle(OPEN_CLASS, open)
  toggle.setAttribute('aria-expanded', String(open))
}

function initColumnFilter(filter) {
  const toggle = filter.querySelector('[data-column-filter-toggle]')

  toggle.addEventListener('click', () => {
    setOpen(filter, toggle, !filter.classList.contains(OPEN_CLASS))
  })

  // Going back can show the page as it was left, without loading it again.
  // The user left it, so drop the checkbox changes they did not apply and
  // close the panel, as a fresh load would.
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) {
      return
    }
    for (const form of filter.querySelectorAll('form')) {
      form.reset()
    }
    // Closing hides whatever had focus in the panel, so keep the user's place
    // on the button that opens it.
    if (
      filter.contains(document.activeElement) &&
      document.activeElement !== toggle
    ) {
      toggle.focus()
    }
    setOpen(filter, toggle, false)
  })
}

export function initColumnFilters() {
  document.querySelectorAll('[data-column-filter]').forEach(initColumnFilter)
}
