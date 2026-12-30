import { pageErrorText } from '../common/error-text/error-text.js'
import { parseHtml, text } from '../test-helpers/parse-html.js'
import { renderTemplate } from '../test-helpers/render-template.js'

const AFTER_BUTTON_LINK =
  '[data-testid="sign-in-again-button"] ~ .govuk-body a.govuk-link'

const render = (context) =>
  parseHtml(renderTemplate('auth/session-expired.njk', context))

describe('session expired page', () => {
  test('shows the heading, paragraphs and button it is given, not words of its own', () => {
    const document = render({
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

    expect(text(document, 'h1').trim()).toBe('A heading')
    expect(text(document, '[data-testid="session-expired-body"]').trim()).toBe(
      'A first line.'
    )
    const button = document.querySelector(
      '[data-testid="sign-in-again-button"]'
    )
    expect(text(document, '[data-testid="sign-in-again-button"]').trim()).toBe(
      'Press me'
    )
    expect(button.getAttribute('href')).toBe('/auth/login')
    expect(text(document, AFTER_BUTTON_LINK)).toBe('Elsewhere')
    expect(document.querySelector(AFTER_BUTTON_LINK).getAttribute('href')).toBe(
      '/elsewhere'
    )
    expect(document.documentElement.outerHTML).not.toContain('Sign in again')
    expect(document.documentElement.outerHTML).not.toContain(
      'Your session has ended'
    )
  })

  test("shows error-text.yaml's words: a paragraph, the button, then the home link", () => {
    const page = pageErrorText('sessionExpired')
    const document = render({
      pageTitle: page.tabTitle,
      heading: page.title,
      body: page.body,
      button: page.button,
      afterButton: page.afterButton
    })

    expect(text(document, 'h1').trim()).toBe('You have been signed out')
    expect(text(document, '[data-testid="session-expired-body"]').trim()).toBe(
      'Your session has ended, so we signed you out to keep your account secure. Your saved answers are safe.'
    )
    expect(text(document, '[data-testid="sign-in-again-button"]').trim()).toBe(
      'Sign in again'
    )
    expect(text(document, AFTER_BUTTON_LINK)).toBe('Return to the home page')
    expect(document.querySelector(AFTER_BUTTON_LINK).getAttribute('href')).toBe(
      '/'
    )
  })
})
