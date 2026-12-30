import { renderComponent } from '../../test-helpers/component-helpers.js'
import { all, text } from '../../../test-helpers/parse-html.js'

const siteDetails = {
  targetPercentage: '10%',
  redLineBoundaryArea: '1.23ha'
}

function tiles(document) {
  return all(document, '.app-site-details__tile').map((tile) => ({
    label: text(tile, 'h3').trim(),
    value: text(tile, 'p').trim()
  }))
}

describe('Site details component', () => {
  test('renders the target percentage and the red line boundary area', () => {
    const document = renderComponent('site-details', siteDetails)

    expect(text(document, '#site-details-heading')).toBe('Site details')
    expect(tiles(document)).toEqual([
      { label: 'Biodiversity Net Gain target percentage', value: '10%' },
      { label: 'Red line boundary area', value: '1.23ha' }
    ])
  })

  test('labels the section by its heading, and renders no links', () => {
    const document = renderComponent('site-details', siteDetails)

    expect(
      document.querySelector('section').getAttribute('aria-labelledby')
    ).toBe('site-details-heading')
    expect(all(document, 'a')).toHaveLength(0)
  })
})
