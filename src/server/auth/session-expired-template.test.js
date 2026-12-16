import { load } from 'cheerio'

import { pageErrorText } from '../common/error-text/error-text.js'
import { renderTemplate } from '../test-helpers/render-template.js'

describe('session expired page', () => {
  const page = pageErrorText('sessionExpired')
  const $ = load(
    renderTemplate('auth/session-expired.njk', {
      pageTitle: page.title,
      heading: page.title,
      body: page.body,
      button: page.button,
      afterButton: page.afterButton
    })
  )

  test("shows error-text.yaml's heading and paragraph, marked for tests", () => {
    expect($('h1').text().trim()).toBe('You have been signed out')
    expect($('[data-testid="session-expired-body"]').text().trim()).toBe(
      'Your session has ended, so we signed you out to keep your account secure. Your saved answers are safe.'
    )
  })

  test('offers to sign in again, then links back to the home page', () => {
    const button = $('[data-testid="sign-in-again-button"]')
    expect(button.text().trim()).toBe('Sign in again')
    expect(button.attr('href')).toBe('/auth/login')

    const link = $('.govuk-body a.govuk-link')
    expect(link.text()).toBe('Return to the home page')
    expect(link.attr('href')).toBe('/')
    expect(button.nextAll('.govuk-body').find('a.govuk-link').length).toBe(1)
  })
})
