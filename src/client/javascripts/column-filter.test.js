// @vitest-environment happy-dom
import { initColumnFilters } from './column-filter.js'
import { renderTemplateIntoDocument } from '../../server/test-helpers/render-template.js'
import { withColumnChoices } from '../../server/common/helpers/table-columns.js'

beforeAll(() => {
  window.happyDOM.settings.enableJavaScriptEvaluation = false
  window.happyDOM.settings.disableCSSFileLoading = true
  window.happyDOM.settings.handleDisabledFileLoadingAsSuccess = true
})

const GRID = {
  columns: [{ text: 'Ref' }, { text: 'Status' }, { text: 'Units' }],
  habitatRows: [],
  totalsRow: []
}

function renderPage({ open = false } = {}) {
  renderTemplateIntoDocument('common/templates/habitat-baseline-page.njk', {
    crumb: 'test-crumb',
    unitSummary: {},
    ...withColumnChoices(GRID, {
      tableId: 'area-baseline',
      action: '/',
      choices: {
        openTable: open ? 'area-baseline' : null,
        hiddenIn: () => ['Units']
      }
    })
  })
  initColumnFilters()
}

const toggle = () => document.querySelector('[data-column-filter-toggle]')
const isOpen = () =>
  document
    .querySelector('[data-column-filter]')
    .classList.contains('app-column-filter--open')
const box = (name) => document.querySelector(`input[value="${name}"]`)

function returnToPage(persisted) {
  const event = new window.Event('pageshow')
  Object.defineProperty(event, 'persisted', { value: persisted })
  window.dispatchEvent(event)
}

describe('column filter panel (BMD-1253)', () => {
  test('opens and closes, with the same button text', () => {
    renderPage()
    expect(isOpen()).toBe(false)
    expect(toggle().getAttribute('aria-expanded')).toBe('false')

    toggle().click()
    expect(isOpen()).toBe(true)
    expect(toggle().getAttribute('aria-expanded')).toBe('true')
    expect(toggle().textContent.trim()).toBe('Show / hide columns')

    toggle().click()
    expect(isOpen()).toBe(false)
    expect(toggle().getAttribute('aria-expanded')).toBe('false')
    expect(toggle().textContent.trim()).toBe('Show / hide columns')
  })

  test('the button names the panel it controls', () => {
    renderPage()

    expect(
      document.getElementById(toggle().getAttribute('aria-controls'))
    ).not.toBeNull()
  })

  test('stays open when the server rendered it open', () => {
    renderPage({ open: true })

    expect(isOpen()).toBe(true)
    toggle().click()
    expect(isOpen()).toBe(false)
  })

  test('keeps changes that were not applied while the panel is closed', () => {
    renderPage()
    toggle().click()
    box('Status').checked = false

    toggle().click()
    toggle().click()

    expect(box('Status').checked).toBe(false)
  })

  test('drops them, and closes, when the browser restores the page', () => {
    renderPage()
    toggle().click()
    box('Status').checked = false
    box('Units').checked = true

    returnToPage(true)

    expect(isOpen()).toBe(false)
    expect(toggle().getAttribute('aria-expanded')).toBe('false')
    expect(box('Status').checked).toBe(true)
    expect(box('Units').checked).toBe(false)
  })

  test('moves focus from the panel to its button when the browser restores the page', () => {
    renderPage()
    toggle().click()
    box('Status').focus()
    expect(document.activeElement).toBe(box('Status'))

    returnToPage(true)

    expect(document.activeElement).toBe(toggle())
  })

  test('leaves focus alone when it is outside the panel', () => {
    renderPage()
    const outside = document.createElement('button')
    document.body.append(outside)
    outside.focus()

    returnToPage(true)

    expect(document.activeElement).toBe(outside)
  })

  test('leaves the panel the server opened alone on a normal load', () => {
    renderPage({ open: true })

    returnToPage(false)

    expect(isOpen()).toBe(true)
  })

  test('does nothing on a page with no data table', () => {
    document.body.innerHTML = ''

    expect(() => initColumnFilters()).not.toThrow()
  })
})
