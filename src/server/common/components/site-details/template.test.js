import { renderComponent } from '../../test-helpers/component-helpers.js'

const siteDetails = {
  targetPercentage: '10%',
  redLineBoundaryArea: '1.23ha'
}

function tiles($) {
  return $('.app-unit-type-summary__tile')
    .map((_, tile) => ({
      label: $(tile).find('h3').text().trim(),
      value: $(tile).find('p').text().trim()
    }))
    .get()
}

describe('Site details component', () => {
  test('renders the target percentage and the red line boundary area', () => {
    const $ = renderComponent('site-details', siteDetails)

    expect($('#site-details-heading').text()).toBe('Site details')
    expect(tiles($)).toEqual([
      { label: 'Biodiversity Net Gain target percentage', value: '10%' },
      { label: 'Red line boundary area', value: '1.23ha' }
    ])
  })

  test('labels the section by its heading, and renders no links', () => {
    const $ = renderComponent('site-details', siteDetails)

    expect($('section').attr('aria-labelledby')).toBe('site-details-heading')
    expect($('a')).toHaveLength(0)
  })
})
