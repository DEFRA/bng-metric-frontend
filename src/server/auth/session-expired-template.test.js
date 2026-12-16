import { load } from 'cheerio'

import { pageErrorText } from '../common/error-text/error-text.js'
import { renderTemplate } from '../test-helpers/render-template.js'

const render = (context) =>
  load(renderTemplate('auth/session-expired.njk', context))

describe('session expired page', () => {
  test('shows the heading, paragraphs and button it is given, not words of its own', () => {
    const $ = render({
      pageTitle: 'A tab',
      heading: 'A heading',
      body: [{ before: 'A first line.' }],
      button: 'Press me',
      afterButton: [
        {
          before: '',
          link: { text: 'Elsewhere', href: '/elsewhere' },
          after: ''
        }
      ]
    })

    expect($('h1').text().trim()).toBe('A heading')
    expect($('[data-testid="session-expired-body"]').text().trim()).toBe(
      'A first line.'
    )
    const button = $('[data-testid="sign-in-again-button"]')
    expect(button.text().trim()).toBe('Press me')
    expect(button.attr('href')).toBe('/auth/login')
    const after = button.nextAll('.govuk-body').find('a.govuk-link')
    expect(after.text()).toBe('Elsewhere')
    expect(after.attr('href')).toBe('/elsewhere')
    expect($.html()).not.toContain('Sign in again')
    expect($.html()).not.toContain('Your session has ended')
  })

  test("shows error-text.yaml's words: a paragraph, the button, then the home link", () => {
    const page = pageErrorText('sessionExpired')
    const $ = render({
      pageTitle: page.tabTitle,
      heading: page.title,
      body: page.body,
      button: page.button,
      afterButton: page.afterButton
    })

    expect($('h1').text().trim()).toBe('You have been signed out')
    expect($('[data-testid="session-expired-body"]').text().trim()).toBe(
      'Your session has ended, so we signed you out to keep your account secure. Your saved answers are safe.'
    )
    const button = $('[data-testid="sign-in-again-button"]')
    expect(button.text().trim()).toBe('Sign in again')
    const link = button.nextAll('.govuk-body').find('a.govuk-link')
    expect(link.text()).toBe('Return to the home page')
    expect(link.attr('href')).toBe('/')
  })
})
