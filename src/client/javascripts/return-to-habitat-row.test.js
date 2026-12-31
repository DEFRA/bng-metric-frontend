// @vitest-environment jsdom
import { createAll, Tabs } from 'govuk-frontend'

import { initReturnToHabitatRow } from './return-to-habitat-row.js'
import { renderTemplateIntoDocument } from '../../server/test-helpers/render-template.js'
import {
  NO_COLUMN_CHOICES,
  withColumnChoices
} from '../../server/common/helpers/table-columns.js'
import { habitatRowId } from '../../shared/habitat-row.js'

const RETAINED_ID = 'aa0e8400-e29b-41d4-a716-446655440001'
const CREATED_ID = 'aa0e8400-e29b-41d4-a716-446655440002'

function refRow(featureId, ref) {
  return [
    {
      text: ref,
      href: `/post-intervention-habitat-details?featureId=${featureId}`,
      linkId: habitatRowId(featureId)
    },
    { text: 'Complete' }
  ]
}

function tabPanel(id, label, rows) {
  return {
    id,
    label,
    heading: `${label} habitats`,
    detailsRegionLabel: `${label} habitats`,
    ...withColumnChoices(
      {
        columns: [{ text: 'Ref' }, { text: 'Status' }],
        habitatRows: rows,
        totalsRow: []
      },
      {
        tableId: `area-post-intervention-${id}`,
        action: '/',
        choices: NO_COLUMN_CHOICES
      }
    )
  }
}

// The post-intervention list page, as the server renders it, with its tabs
// started as the page starts them: in the tabbed layout, on a wide screen.
function renderListPage({ wide = true } = {}) {
  renderTemplateIntoDocument(
    'common/templates/habitat-post-intervention-page.njk',
    {
      crumb: 'test-crumb',
      unitSummary: {},
      interventionTabsTitle: 'Intervention type',
      retainedTab: tabPanel('retained', 'Retained', [
        refRow(RETAINED_ID, 'R-1')
      ]),
      createdTab: tabPanel('created', 'Created', [refRow(CREATED_ID, 'C-1')])
    }
  )
  document.body.classList.add('govuk-frontend-supported')
  document.documentElement.style.setProperty(
    '--govuk-breakpoint-tablet',
    '40.0625em'
  )
  window.matchMedia = vi.fn(() => ({
    matches: wide,
    addEventListener: vi.fn()
  }))
  return createAll(Tabs)
}

const panel = (id) => document.getElementById(id)
const isHidden = (id) =>
  panel(id).classList.contains('govuk-tabs__panel--hidden')
const rowLink = (featureId) => document.getElementById(habitatRowId(featureId))

describe('returning to a habitat’s row on its list', () => {
  let scrolledTo

  beforeEach(() => {
    scrolledTo = []
    window.HTMLElement.prototype.scrollIntoView = vi.fn(function (options) {
      scrolledTo.push({ element: this, options })
    })
  })

  afterEach(() => {
    window.history.replaceState(null, '', window.location.pathname)
  })

  test('shows the tab that holds the habitat, not the first one', () => {
    window.history.replaceState(null, '', `#${habitatRowId(CREATED_ID)}`)
    const tabs = renderListPage()

    initReturnToHabitatRow(tabs)

    expect(isHidden('created')).toBe(false)
    expect(isHidden('retained')).toBe(true)
    expect(
      document
        .querySelector('.govuk-tabs__list-item--selected a')
        .getAttribute('href')
    ).toBe('#created')
  })

  test('scrolls to the row and moves keyboard focus to its Ref link, without the focus scrolling', () => {
    window.history.replaceState(null, '', `#${habitatRowId(CREATED_ID)}`)
    const tabs = renderListPage()
    const focus = vi.spyOn(rowLink(CREATED_ID), 'focus')

    initReturnToHabitatRow(tabs)

    expect(document.activeElement).toBe(rowLink(CREATED_ID))
    expect(focus).toHaveBeenCalledWith({ preventScroll: true })
    expect(scrolledTo).toEqual([
      { element: rowLink(CREATED_ID), options: { block: 'start' } }
    ])
  })

  test('leaves the URL as it is, so the browser’s back button and a refresh behave as they would', () => {
    const fragment = `#${habitatRowId(CREATED_ID)}`
    window.history.replaceState(null, '', fragment)
    const historyLength = window.history.length
    const tabs = renderListPage()

    initReturnToHabitatRow(tabs)

    expect(window.location.hash).toBe(fragment)
    expect(window.history.length).toBe(historyLength)
  })

  test('keeps the first tab when it holds the habitat', () => {
    window.history.replaceState(null, '', `#${habitatRowId(RETAINED_ID)}`)
    const tabs = renderListPage()

    initReturnToHabitatRow(tabs)

    expect(isHidden('retained')).toBe(false)
    expect(isHidden('created')).toBe(true)
    expect(document.activeElement).toBe(rowLink(RETAINED_ID))
  })

  test('on a narrow screen, where every tab’s table is shown, scrolls to the row', () => {
    window.history.replaceState(null, '', `#${habitatRowId(CREATED_ID)}`)
    const tabs = renderListPage({ wide: false })

    initReturnToHabitatRow(tabs)

    expect(isHidden('retained')).toBe(false)
    expect(isHidden('created')).toBe(false)
    expect(document.activeElement).toBe(rowLink(CREATED_ID))
    expect(scrolledTo).toHaveLength(1)
  })

  test('on a page with no tabs, as a baseline list, scrolls to the row', () => {
    window.history.replaceState(null, '', `#${habitatRowId(RETAINED_ID)}`)
    document.body.innerHTML = `<table><tbody><tr><td><a class="govuk-link" id="${habitatRowId(RETAINED_ID)}" href="/baseline-habitat-details">R-1</a></td></tr></tbody></table>`

    initReturnToHabitatRow()

    expect(document.activeElement).toBe(rowLink(RETAINED_ID))
    expect(scrolledTo).toHaveLength(1)
  })

  test.each([
    ['getTab', ['getTab']],
    ['getCurrentTab', ['getCurrentTab']],
    ['hideTab and showTab', ['hideTab', 'showTab']]
  ])(
    'still scrolls to and focuses the row when the Tabs have no %s',
    (_label, methods) => {
      window.history.replaceState(null, '', `#${habitatRowId(CREATED_ID)}`)
      const tabs = renderListPage()
      for (const method of methods) {
        tabs[0][method] = undefined
      }

      initReturnToHabitatRow(tabs)

      expect(isHidden('created')).toBe(true)
      expect(document.activeElement).toBe(rowLink(CREATED_ID))
      expect(scrolledTo).toHaveLength(1)
    }
  )

  test.each([
    ['a habitat no longer on the list', `#${habitatRowId('gone')}`],
    ['a tab', '#created'],
    ['nothing', ''],
    ['a fragment that is not valid', '#%E0%A4%A']
  ])(
    'leaves the list as it opens, on its first tab, when the fragment names %s',
    (_label, fragment) => {
      window.history.replaceState(null, '', fragment || '#')
      const tabs = renderListPage()
      const before = {
        retained: isHidden('retained'),
        created: isHidden('created')
      }

      initReturnToHabitatRow(tabs)

      expect({
        retained: isHidden('retained'),
        created: isHidden('created')
      }).toEqual(before)
      expect(scrolledTo).toHaveLength(0)
    }
  )
})
