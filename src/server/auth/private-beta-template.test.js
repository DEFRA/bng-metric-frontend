import { parseHtml, text } from '../test-helpers/parse-html.js'
import { pageErrorText } from '../common/error-text/error-text.js'
import { renderTemplate } from '../test-helpers/render-template.js'

describe('Private Beta drop-out page (BMD-1104 AC9)', () => {
  const page = pageErrorText('privateBeta')
  const document = parseHtml(
    renderTemplate('auth/private-beta.njk', {
      pageTitle: page.tabTitle,
      heading: page.title,
      body: page.body
    })
  )

  test('shows the heading', () => {
    expect(text(document, 'h1')).toContain('You cannot use this service yet')
  })

  test('says the service is in private beta, in the first paragraph', () => {
    expect(text(document, '[data-testid="private-beta-body"]')).toBe(
      'This service is currently in private beta. Only invited users can use it.'
    )
  })

  test('tells the user to use the metric tool (spreadsheet), and links to it', () => {
    const link = document.querySelector('.govuk-body a.govuk-link')
    expect(link.parentElement.textContent).toBe(
      'Use the metric tool (spreadsheet) to calculate biodiversity value.'
    )
    expect(text(document, '.govuk-body a.govuk-link')).toBe(
      'metric tool (spreadsheet)'
    )
    expect(link.getAttribute('href')).toBe(
      'https://www.gov.uk/government/publications/statutory-biodiversity-metric-tools-and-guides'
    )
  })
})
