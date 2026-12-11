// @vitest-environment happy-dom
/* global MouseEvent, HTMLFormElement */
import { initCookieBanner, removeAnalyticsCookies } from './cookie-banner.js'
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

const QUESTION = { question: true, confirmation: null, returnUrl: '/' }

const confirmationFor = (choice) =>
  document.querySelector(`[data-cookie-banner-confirmation="${choice}"]`)

/** Choose Accept or Reject on the question, as the user would. */
function choose(text) {
  const button = [...document.querySelectorAll('button')].find((b) =>
    b.textContent.includes(text)
  )
  document.querySelector('[data-cookie-banner-form]').requestSubmit(button)
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  delete window.gtag
})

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
    ['Accept analytics cookies', 'yes', 'accepted', 'rejected'],
    ['Reject analytics cookies', 'no', 'rejected', 'accepted']
  ])(
    '%s saves the choice without leaving the page and confirms it in place',
    async (button, analytics, shown, notShown) => {
      const fetch = vi.fn().mockResolvedValue({ ok: true, status: 200 })
      vi.stubGlobal('fetch', fetch)
      const submit = vi.spyOn(HTMLFormElement.prototype, 'submit')
      renderHome(QUESTION)
      initCookieBanner()

      choose(button)

      await vi.waitFor(() =>
        expect(document.activeElement).toBe(confirmationFor(shown))
      )
      const [url, request] = fetch.mock.calls[0]
      expect(new URL(url).pathname).toBe('/cookies/banner')
      expect(request.method).toBe('POST')
      expect(request.headers).toEqual({ Accept: 'application/json' })
      expect(Object.fromEntries(request.body)).toEqual({
        crumb: 'test-crumb',
        returnUrl: '/',
        analytics
      })
      expect(submit).not.toHaveBeenCalled()
      expect(
        document.querySelector('[data-cookie-banner-question]').hidden
      ).toBe(true)
      expect(confirmationFor(shown).hidden).toBe(false)
      expect(confirmationFor(notShown).hidden).toBe(true)
      expect(banner().hidden).toBe(false)
    }
  )

  test.each([
    ['Accept analytics cookies', 'Reject analytics cookies', 'yes', 'accepted'],
    ['Reject analytics cookies', 'Accept analytics cookies', 'no', 'rejected']
  ])(
    'keeps only %s when %s is chosen before it is saved',
    async (first, second, analytics, shown) => {
      let finishSave
      const fetch = vi.fn(
        () =>
          new Promise((resolve) => {
            finishSave = () => resolve({ ok: true })
          })
      )
      vi.stubGlobal('fetch', fetch)
      window.gtag = vi.fn()
      renderHome(QUESTION)
      initCookieBanner()

      choose(first)
      choose(second)
      finishSave()

      await vi.waitFor(() =>
        expect(document.activeElement).toBe(confirmationFor(shown))
      )
      expect(fetch).toHaveBeenCalledOnce()
      expect(fetch.mock.calls[0][1].body.get('analytics')).toBe(analytics)
      expect(
        document.querySelectorAll(
          '[data-cookie-banner-confirmation]:not([hidden])'
        )
      ).toHaveLength(1)
      expect(window.gtag).toHaveBeenCalledTimes(analytics === 'yes' ? 1 : 0)
    }
  )

  test('Accept tells Google Tag Manager analytics cookies are now allowed', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true }))
    window.gtag = vi.fn()
    renderHome(QUESTION)
    initCookieBanner()

    choose('Accept analytics cookies')

    await vi.waitFor(() =>
      expect(window.gtag).toHaveBeenCalledWith('consent', 'update', {
        analytics_storage: 'granted'
      })
    )
  })

  test('Reject removes any Google Analytics cookies', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true }))
    renderHome(QUESTION)
    initCookieBanner()
    vi.spyOn(document, 'cookie', 'get').mockReturnValue('_ga=1; other=kept')
    const set = vi.spyOn(document, 'cookie', 'set').mockImplementation(() => {})

    choose('Reject analytics cookies')

    await vi.waitFor(() =>
      expect(set).toHaveBeenCalledWith(
        '_ga=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/'
      )
    )
    expect(set.mock.calls.flat().join()).not.toContain('other')
  })

  test('removes Google Analytics cookies on the host and every parent domain', () => {
    const writes = []
    vi.spyOn(document, 'cookie', 'get').mockReturnValue(
      '_ga=1; session=abc; _gid=2'
    )
    vi.spyOn(document, 'cookie', 'set').mockImplementation((value) =>
      writes.push(value)
    )
    vi.spyOn(window, 'location', 'get').mockReturnValue({
      hostname: 'calculate.example.gov.uk'
    })

    removeAnalyticsCookies()

    const expired = '=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/'
    expect(writes).toEqual(
      ['_ga', '_gid'].flatMap((name) => [
        `${name}${expired}`,
        `${name}${expired};domain=.calculate.example.gov.uk`,
        `${name}${expired};domain=.example.gov.uk`,
        `${name}${expired};domain=.gov.uk`
      ])
    )
  })

  test('Reject leaves Google Tag Manager consent denied', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true }))
    window.gtag = vi.fn()
    renderHome(QUESTION)
    initCookieBanner()

    choose('Reject analytics cookies')

    await vi.waitFor(() =>
      expect(document.activeElement).toBe(confirmationFor('rejected'))
    )
    expect(window.gtag).not.toHaveBeenCalled()
  })

  test('Accept grants analytics consent only once the choice is saved', async () => {
    let finishSave
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise((resolve) => {
            finishSave = () => resolve({ ok: true })
          })
      )
    )
    window.gtag = vi.fn()
    renderHome(QUESTION)
    initCookieBanner()

    choose('Accept analytics cookies')
    await Promise.resolve()

    expect(window.gtag).not.toHaveBeenCalled()
    expect(confirmationFor('accepted').hidden).toBe(true)

    finishSave()

    await vi.waitFor(() =>
      expect(window.gtag).toHaveBeenCalledExactlyOnceWith('consent', 'update', {
        analytics_storage: 'granted'
      })
    )
  })

  test.each([
    [
      'Accept analytics cookies',
      'the save is refused',
      'yes',
      'accepted',
      () => vi.fn().mockResolvedValue({ ok: false })
    ],
    [
      'Accept analytics cookies',
      'the network fails',
      'yes',
      'accepted',
      () => vi.fn().mockRejectedValue(new Error('offline'))
    ],
    [
      'Reject analytics cookies',
      'the save is refused',
      'no',
      'rejected',
      () => vi.fn().mockResolvedValue({ ok: false })
    ],
    [
      'Reject analytics cookies',
      'the network fails',
      'no',
      'rejected',
      () => vi.fn().mockRejectedValue(new Error('offline'))
    ]
  ])(
    '%s posts the form as without JavaScript, granting no consent, when %s',
    async (button, _, analytics, confirmation, failing) => {
      vi.stubGlobal('fetch', failing())
      window.gtag = vi.fn()
      const submit = vi
        .spyOn(HTMLFormElement.prototype, 'submit')
        .mockImplementation(() => {})
      renderHome(QUESTION)
      initCookieBanner()

      choose(button)

      await vi.waitFor(() => expect(submit).toHaveBeenCalledOnce())
      expect(
        document.querySelector(
          '[data-cookie-banner-form] input[name="analytics"]'
        ).value
      ).toBe(analytics)
      expect(confirmationFor(confirmation).hidden).toBe(true)
      expect(window.gtag).not.toHaveBeenCalled()
    }
  )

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
