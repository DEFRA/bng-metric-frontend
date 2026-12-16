import { load } from 'cheerio'

import { pageErrorText } from '../common/error-text/error-text.js'
import { renderTemplate } from '../test-helpers/render-template.js'

describe('Private Beta drop-out page (BMD-1104 AC9)', () => {
  const page = pageErrorText('privateBeta')
  const $ = load(
    renderTemplate('auth/private-beta.njk', {
      pageTitle: page.tabTitle,
      heading: page.title,
      body: page.body
    })
  )

  test('shows the heading', () => {
    expect($('h1').text()).toContain('You cannot use this service yet')
  })

  test('says the service is in private beta, in the first paragraph', () => {
    expect($('[data-testid="private-beta-body"]').text()).toBe(
      'This service is currently in private beta. Only invited users can use it.'
    )
  })

  test('tells the user to use the metric tool (spreadsheet), and links to it', () => {
    const link = $('.govuk-body a.govuk-link')
    expect(link.parent().text()).toBe(
      'Use the metric tool (spreadsheet) to calculate biodiversity value.'
    )
    expect(link.text()).toBe('metric tool (spreadsheet)')
    expect(link.attr('href')).toBe(
      'https://www.gov.uk/government/publications/statutory-biodiversity-metric-tools-and-guides'
    )
  })
})
