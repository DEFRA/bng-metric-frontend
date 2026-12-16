import { load } from 'cheerio'

import { pageErrorText } from '../common/error-text/error-text.js'
import { renderTemplate } from '../test-helpers/render-template.js'

describe('signed out page', () => {
  const page = pageErrorText('signedOut')
  const $ = load(
    renderTemplate('auth/signed-out.njk', {
      pageTitle: 'Signed out',
      heading: page.title,
      body: page.body
    })
  )

  test("shows error-text.yaml's heading and paragraph, marked for tests", () => {
    expect($('h1').text().trim()).toBe('You have been signed out')
    expect($('[data-testid="signed-out-body"]').text().trim()).toBe(
      'You have been signed out of the BNG metric service.'
    )
  })

  test('links back to the home page', () => {
    const link = $('.govuk-body a.govuk-link')
    expect(link.text()).toBe('Return to the home page')
    expect(link.attr('href')).toBe('/')
  })
})
