import { renderComponent } from '../../test-helpers/component-helpers.js'
import { all, text } from '../../../test-helpers/parse-html.js'

const summary = {
  id: 'area-habitats',
  label: 'Area habitats',
  netPercentageChange: '-100.00%',
  status: { text: 'Not met', classes: 'govuk-tag--red' },
  tradingRules: { text: 'View trading rules' },
  baseline: {
    units: '1.52 units',
    action: { text: 'View on-site baseline' }
  },
  postIntervention: {
    heading: 'On-site post intervention',
    units: '0.00 units',
    action: { text: 'Upload post-intervention file', href: '/upload' }
  },
  netUnitChange: '-1.52 units'
}

describe('Unit type summary component', () => {
  test('renders the supplied summary values and status', () => {
    const document = renderComponent('unit-type-summary', summary)

    expect(document.querySelector('section').getAttribute('aria-label')).toBe(
      'Area habitats'
    )
    expect(all(document, '#area-habitats-heading')).toHaveLength(0)
    expect(all(document, '.app-unit-type-summary__tile')).toHaveLength(5)
    expect(text(document, '.govuk-tag')).toBe('Not met')
    expect(
      document.querySelector('.govuk-tag').classList.contains('govuk-tag--red')
    ).toBe(true)
    expect(text(document, 'section')).toContain('-100.00%')
    expect(text(document, 'section')).toContain('1.52 units')
    expect(text(document, 'section')).toContain('-1.52 units')
  })

  test('supports linked and text-only actions', () => {
    const document = renderComponent('unit-type-summary', summary)

    expect(all(document, 'a')).toHaveLength(1)
    expect(document.querySelector('a').getAttribute('href')).toBe('/upload')
    expect(text(document, 'a')).toBe('Upload post-intervention file')
    expect(text(document, 'section')).toContain('View trading rules')
    expect(text(document, 'section')).toContain('View on-site baseline')
  })

  test('renders the heading as a link when headingHref is supplied', () => {
    const document = renderComponent('unit-type-summary', {
      ...summary,
      headingHref: '/projects/123/area-summary'
    })

    const headingLinks = all(document, '#area-habitats-heading a')

    expect(headingLinks).toHaveLength(1)
    expect(headingLinks[0].getAttribute('href')).toBe(
      '/projects/123/area-summary'
    )
    expect(text(document, '#area-habitats-heading a')).toBe('Area habitats')
    expect(
      document.querySelector('section').getAttribute('aria-labelledby')
    ).toBe('area-habitats-heading')
    expect(
      document.querySelector('section').getAttribute('aria-label')
    ).toBeNull()
  })

  test('uses body typography for the text-only post-intervention action', () => {
    const document = renderComponent('unit-type-summary', {
      ...summary,
      postIntervention: {
        ...summary.postIntervention,
        action: { text: 'View on-site post intervention' }
      }
    })
    const postInterventionTile = all(
      document,
      '.app-unit-type-summary__secondary .app-unit-type-summary__tile'
    )[1]
    const action = all(postInterventionTile, 'p.govuk-body')

    expect(action).toHaveLength(1)
    expect(action[0].classList.contains('govuk-!-margin-bottom-0')).toBe(true)
    expect(text(postInterventionTile, 'p.govuk-body').trim()).toBe(
      'View on-site post intervention'
    )
  })

  test('does not render an empty status when one does not apply', () => {
    const document = renderComponent('unit-type-summary', {
      ...summary,
      netPercentageChange: 'N/A',
      status: null
    })

    expect(text(document, 'section')).toContain('N/A')
    expect(all(document, '.govuk-tag')).toHaveLength(0)
  })

  test('omits the post-intervention action when one does not apply', () => {
    const document = renderComponent('unit-type-summary', {
      ...summary,
      postIntervention: { units: '1.64 units', action: null }
    })
    const postInterventionTile = all(
      document,
      '.app-unit-type-summary__secondary .app-unit-type-summary__tile'
    )[1]

    expect(postInterventionTile.textContent).toContain('1.64 units')
    expect(all(postInterventionTile, '.govuk-body')).toHaveLength(0)
    expect(postInterventionTile.textContent).not.toContain(
      'View on-site post intervention'
    )
  })

  test('omits the baseline action when one does not apply', () => {
    const document = renderComponent('unit-type-summary', {
      ...summary,
      baseline: { units: '0.00 units', action: null }
    })
    const baselineTile = all(
      document,
      '.app-unit-type-summary__secondary .app-unit-type-summary__tile'
    )[0]

    expect(baselineTile.textContent).toContain('0.00 units')
    expect(all(baselineTile, '.govuk-body')).toHaveLength(0)
    expect(baselineTile.textContent).not.toContain('View on-site baseline')
  })
})

describe('Unit type summary trading-rules status', () => {
  test('renders the status as a tag inside the Trading Rules tile', () => {
    const document = renderComponent('unit-type-summary', {
      ...summary,
      status: null,
      tradingRules: {
        text: 'View trading rules',
        status: { text: 'Not met', classes: 'govuk-tag--red' }
      }
    })

    const tiles = all(document, '.app-unit-type-summary__tile').filter((el) =>
      el.textContent.includes('Trading Rules')
    )
    expect(tiles).toHaveLength(1)
    const [tile] = tiles

    expect(text(tile, '.govuk-tag')).toBe('Not met')
    expect(
      tile.querySelector('.govuk-tag').classList.contains('govuk-tag--red')
    ).toBe(true)
    expect(tile.textContent).toContain('View trading rules')
  })

  test('renders a green tag for Met', () => {
    const document = renderComponent('unit-type-summary', {
      ...summary,
      status: null,
      tradingRules: {
        text: 'View trading rules',
        status: { text: 'Met', classes: 'govuk-tag--green' }
      }
    })

    expect(text(document, '.govuk-tag')).toBe('Met')
    expect(
      document
        .querySelector('.govuk-tag')
        .classList.contains('govuk-tag--green')
    ).toBe(true)
  })

  test('renders no tag when there is no status, leaving the tile as it was', () => {
    const document = renderComponent('unit-type-summary', {
      ...summary,
      status: null,
      tradingRules: { text: 'View trading rules', status: null }
    })

    expect(all(document, '.govuk-tag')).toHaveLength(0)
    expect(text(document, 'section')).toContain('View trading rules')
  })
})
