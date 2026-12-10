// @vitest-environment happy-dom
/* global MouseEvent */
import { initCookieBanner } from './cookie-banner.js'
import { renderTemplateIntoDocument } from '../../server/test-helpers/render-template.js'
import { runAxeChecks } from '../../server/test-helpers/axe-helper.js'

beforeAll(() => {
  window.happyDOM.settings.enableJavaScriptEvaluation = false
  window.happyDOM.settings.disableCSSFileLoading = true
  window.happyDOM.settings.handleDisabledFileLoadingAsSuccess = true
})

const renderHome = (cookieBanner) =>
  renderTemplateIntoDocument('home/index.njk', {
    crumb: 'test-crumb',
    cookieBanner
  })

const banner = () => document.querySelector('.govuk-cookie-banner')

describe('cookie banner (BMD-568)', () => {
  test('AC4, AC5: moves focus to the confirmation', () => {
    renderHome({
      question: false,
      confirmation: 'accepted',
      returnUrl: '/'
    })
    initCookieBanner()

    expect(document.activeElement).toBe(
      document.querySelector('[data-cookie-banner-confirmation]')
    )
    expect(document.activeElement.getAttribute('role')).toBe('alert')
  })

  test('AC7: Hide removes the confirmation in place', () => {
    renderHome({
      question: false,
      confirmation: 'rejected',
      returnUrl: '/'
    })
    initCookieBanner()

    const hide = document.querySelector('[data-cookie-banner-hide]')
    const click = new MouseEvent('click', { bubbles: true, cancelable: true })
    hide.dispatchEvent(click)

    expect(click.defaultPrevented).toBe(true)
    expect(banner().hidden).toBe(true)
  })

  test('leaves the question, and its focus, alone', () => {
    renderHome({ question: true, confirmation: null, returnUrl: '/' })
    initCookieBanner()

    expect(banner().hidden).toBe(false)
    expect(document.activeElement).toBe(document.body)
  })

  test.each([
    ['question', { question: true, confirmation: null, returnUrl: '/' }],
    [
      'confirmation',
      { question: false, confirmation: 'accepted', returnUrl: '/' }
    ]
  ])('has no accessibility violations with the %s', async (_, cookieBanner) => {
    renderHome(cookieBanner)
    await runAxeChecks(document.documentElement)
  })
})
