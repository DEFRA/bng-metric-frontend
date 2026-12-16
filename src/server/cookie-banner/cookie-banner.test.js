import { createServer } from '../server.js'
import { primeCrumb } from '../common/test-helpers/csrf.js'
import { MAX_RETURN_URL_LENGTH } from '../common/helpers/safe-relative-path.js'

const QUESTION = 'Cookies on Calculate biodiversity net gain'
const ACCEPTED =
  'You’ve accepted analytics cookies. You can <a class="govuk-link" href="/cookies">change your cookie settings</a> at any time.'
const REJECTED =
  'You’ve rejected analytics cookies. You can <a class="govuk-link" href="/cookies">change your cookie settings</a> at any time.'
const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60
// An address longer than the longest return URL the banner's form carries.
const TOO_LONG_PATH = `/about?q=${'a'.repeat(MAX_RETURN_URL_LENGTH)}`

/** The cookies a response sets, as the browser would keep them. */
function setCookies(response) {
  const header = response.headers['set-cookie'] ?? []
  return Array.isArray(header) ? header : [header]
}

function cookieJar() {
  const jar = new Map()
  return {
    keep(response) {
      for (const cookie of setCookies(response)) {
        const [pair, ...attributes] = cookie.split(';')
        const [name, ...value] = pair.split('=')
        const expired = attributes.some((a) => /max-age=0\b/i.test(a.trim()))
        if (expired) {
          jar.delete(name)
        } else {
          jar.set(name, value.join('='))
        }
      }
    },
    set(name, value) {
      jar.set(name, value)
    },
    has(name) {
      return jar.has(name)
    },
    header() {
      return [...jar].map(([name, value]) => `${name}=${value}`).join('; ')
    }
  }
}

const consentOf = (payload) =>
  payload.match(/analytics_storage:'(granted|denied)'/)?.[1] ?? null

describe('cookie banner (BMD-568)', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  async function get(url, jar) {
    const response = await server.inject({
      method: 'GET',
      url,
      headers: { cookie: jar.header() }
    })
    jar.keep(response)
    return response
  }

  async function choose(
    analytics,
    jar,
    returnUrl = '/about?tab=1',
    headers = {}
  ) {
    const { token, cookie } = await primeCrumb(server)
    jar.set('crumb', cookie.split('=')[1])
    const response = await server.inject({
      method: 'POST',
      url: '/cookies/banner',
      payload: { crumb: token, analytics, returnUrl },
      headers: { ...headers, cookie: jar.header() }
    })
    jar.keep(response)
    return response
  }

  test('AC1: asks for a cookie choice before all other page content', async () => {
    const { payload } = await get('/about', cookieJar())

    expect(payload)
      .toContain(`<h2 class="govuk-cookie-banner__heading govuk-heading-m">
          ${QUESTION}`)
    expect(payload).toContain(
      'We use some essential cookies to make this service work.'
    )
    expect(payload).toContain(
      'We’d also like to use analytics cookies so we can understand how you use the service and make improvements.'
    )
    expect(payload).toMatch(
      /<button type="submit" value="yes" name="analytics"[^>]*>\s*Accept analytics cookies/
    )
    expect(payload).toMatch(
      /<button type="submit" value="no" name="analytics"[^>]*>\s*Reject analytics cookies/
    )
    expect(payload).toMatch(
      /<a class="govuk-link" href="\/cookies">View cookies/
    )
    expect(payload).toContain('action="/cookies/banner"')
    expect(payload).toContain('name="returnUrl" value="/about"')
    expect(payload).toMatch(/<input type="hidden" name="crumb" value="[^"]+">/)
    expect(payload.indexOf(QUESTION)).toBeLessThan(
      payload.indexOf('Skip to main content')
    )
  })

  test('AC2: with no choice, GA cookies are removed and none are set', async () => {
    const jar = cookieJar()
    const response = await get('/', jar)

    expect(response.payload).toContain('/^(_ga|_gid)/.test(n)')
    expect(
      setCookies(response).filter((cookie) => cookie.startsWith('_ga'))
    ).toEqual([])
  })

  test('AC4, AC10: Accept saves the choice and confirms it on the same page', async () => {
    const jar = cookieJar()
    const response = await choose('yes', jar)

    expect(response.statusCode).toBe(302)
    expect(response.headers.location).toBe('/about?tab=1')
    const saved = setCookies(response).find((c) =>
      c.startsWith('cookie_preferences=')
    )
    expect(saved.split('; ')).toEqual(
      expect.arrayContaining([
        'cookie_preferences=analytics=yes&version=1',
        `Max-Age=${ONE_YEAR_SECONDS}`,
        'HttpOnly',
        'SameSite=Lax',
        'Path=/'
      ])
    )
    expect(saved).not.toMatch(/domain=/i)

    const page = await get('/about?tab=1', jar)
    expect(page.payload).toContain(ACCEPTED)
    expect(page.payload).toContain('role="alert"')
    expect(page.payload).toContain('tabindex="-1"')
    expect(page.payload).toMatch(
      /<a href="\/about\?tab=1" role="button"[^>]*data-cookie-banner-hide[^>]*>\s*Hide cookie message/
    )
    expect(page.payload).not.toContain('Accept analytics cookies')
  })

  test('AC3, AC8: once accepted, no banner and analytics consent granted', async () => {
    const jar = cookieJar()
    await choose('yes', jar)
    await get('/about?tab=1', jar)

    for (const url of ['/about?tab=1', '/']) {
      const { payload } = await get(url, jar)
      expect(payload).not.toContain('govuk-cookie-banner')
      expect(payload).not.toContain('_gid')
    }
  })

  test('AC5, AC10: Reject saves the choice, confirms it and removes GA cookies', async () => {
    const jar = cookieJar()
    const response = await choose('no', jar)

    expect(setCookies(response)).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^cookie_preferences=analytics=no&version=1;/)
      ])
    )
    const page = await get('/about?tab=1', jar)
    expect(page.payload).toContain(REJECTED)
    expect(page.payload).toContain('/^(_ga|_gid)/.test(n)')

    const reload = await get('/about?tab=1', jar)
    expect(reload.payload).not.toContain('govuk-cookie-banner')
    expect(reload.payload).toContain('/^(_ga|_gid)/.test(n)')
  })

  test('AC6: the Cookies page shows no banner and saves no choice', async () => {
    const jar = cookieJar()
    const response = await get('/cookies', jar)

    expect(response.payload).not.toContain('govuk-cookie-banner')
    expect(jar.has('cookie_preferences')).toBe(false)
  })

  test('AC7: Hide reloads the page without the confirmation, keeping the choice', async () => {
    const jar = cookieJar()
    await choose('yes', jar)
    await get('/about?tab=1', jar)

    const { payload } = await get('/about?tab=1', jar)
    expect(payload).not.toContain('govuk-cookie-banner')
    expect(jar.has('cookie_preferences')).toBe(true)
  })

  test('AC9: clears a choice for an older cookie policy version and asks again', async () => {
    const jar = cookieJar()
    jar.set('cookie_preferences', 'analytics=yes&version=0')
    const response = await get('/about', jar)

    expect(response.payload).toContain(QUESTION)
    expect(response.payload).toContain('/^(_ga|_gid)/.test(n)')
    expect(jar.has('cookie_preferences')).toBe(false)

    await choose('yes', jar)
    expect(jar.header()).toContain('cookie_preferences=analytics=yes&version=1')
  })

  test('AC1: renders both confirmations hidden, for the script to show', async () => {
    const { payload } = await get('/about', cookieJar())

    for (const choice of ['accepted', 'rejected']) {
      expect(payload).toMatch(
        new RegExp(
          `<div class="govuk-cookie-banner__message govuk-width-container" role="alert" tabindex="-1" data-cookie-banner-confirmation="${choice}" hidden>`
        )
      )
    }
    expect(payload).toMatch(
      /<div class="govuk-cookie-banner__message govuk-width-container"[^>]*data-cookie-banner-question/
    )
  })

  test.each([
    ['yes', ACCEPTED],
    ['no', REJECTED]
  ])(
    'saves %s for the script without leaving the page or confirming again',
    async (analytics, confirmation) => {
      const jar = cookieJar()
      const response = await choose(analytics, jar, '/about', {
        accept: 'application/json'
      })

      expect(response.statusCode).toBe(200)
      expect(JSON.parse(response.payload)).toEqual({ saved: true, analytics })
      expect(jar.header()).toContain(
        `cookie_preferences=analytics=${analytics}&version=1`
      )

      const page = await get('/about', jar)
      expect(page.payload).not.toContain('govuk-cookie-banner')
      expect(page.payload).not.toContain(confirmation)
    }
  )

  test('tells the script a choice that is neither Accept nor Reject was not saved', async () => {
    const jar = cookieJar()
    const response = await choose('maybe', jar, '/about', {
      accept: 'application/json'
    })

    expect(response.statusCode).toBe(400)
    expect(JSON.parse(response.payload)).toEqual({ saved: false })
    expect(jar.has('cookie_preferences')).toBe(false)
  })

  test.each([
    ['yes', ACCEPTED],
    ['no', REJECTED]
  ])(
    'confirms %s on the error page it was made on, and only there',
    async (analytics, confirmation) => {
      const jar = cookieJar()
      await choose(analytics, jar, '/no-such-page')

      const errorPage = await get('/no-such-page', jar)
      expect(errorPage.statusCode).toBe(404)
      expect(errorPage.payload).toContain(confirmation)
      expect(errorPage.payload).not.toContain('Accept analytics cookies')

      const next = await get('/about', jar)
      expect(next.payload).not.toContain('govuk-cookie-banner')
    }
  )

  test('starts no session for a visitor who has not chosen', async () => {
    const response = await get('/about', cookieJar())

    expect(
      setCookies(response).filter((cookie) => cookie.startsWith('session='))
    ).toEqual([])
  })

  test('saves no session on a page view with a choice and nothing to confirm', async () => {
    const jar = cookieJar()
    jar.set('cookie_preferences', 'analytics=yes&version=1')
    const response = await get('/about', jar)

    expect(
      setCookies(response).filter((cookie) => cookie.startsWith('session='))
    ).toEqual([])
  })

  test('sees the saved choice on a page the service does not have', async () => {
    const jar = cookieJar()
    jar.set('cookie_preferences', 'analytics=yes&version=1')
    const { statusCode, payload } = await get('/no-such-page', jar)

    expect(statusCode).toBe(404)
    expect(payload).not.toContain('govuk-cookie-banner')
    expect(payload).not.toContain('/^(_ga|_gid)/.test(n)')
    expect(jar.has('cookie_preferences')).toBe(true)
  })

  test('links only to pages in the service, never to a path that leaves it', async () => {
    const { payload } = await get('//attacker.example/path', cookieJar())

    expect(payload).toContain('name="returnUrl" value="/"')
    expect(payload).not.toContain('attacker.example')
  })

  test.each([
    ['the form', {}],
    ['the script', { accept: 'application/json' }]
  ])(
    'keeps a choice saved by %s while a choice for an older version is still held',
    async (_, headers) => {
      const jar = cookieJar()
      jar.set('cookie_preferences', 'analytics=yes&version=0')
      await choose('no', jar, '/about', headers)

      expect(jar.header()).toContain(
        'cookie_preferences=analytics=no&version=1'
      )
      const { payload } = await get('/about', jar)
      expect(payload).not.toContain('Accept analytics cookies')
      expect(jar.header()).toContain(
        'cookie_preferences=analytics=no&version=1'
      )
    }
  )

  test('keeps the confirmation through a redirect and an asset for the next page', async () => {
    const jar = cookieJar()
    await choose('yes', jar)

    const redirect = await get('/manage-projects', jar)
    expect(redirect.statusCode).toBe(302)
    const asset = await get('/favicon.ico', jar)
    expect(asset.statusCode).toBe(204)

    const page = await get('/about?tab=1', jar)
    expect(page.payload).toContain(ACCEPTED)
    const next = await get('/about?tab=1', jar)
    expect(next.payload).not.toContain('govuk-cookie-banner')
  })

  test('shows the banner on error pages', async () => {
    const { statusCode, payload } = await get('/no-such-page', cookieJar())
    expect(statusCode).toBe(404)
    expect(payload).toContain(QUESTION)
  })

  test('returns to the home page for a page outside the service', async () => {
    const response = await choose('yes', cookieJar(), '//example.com/')
    expect(response.headers.location).toBe('/')
  })

  test('returns to the home page from a page whose address is too long to carry', async () => {
    const { payload } = await get(TOO_LONG_PATH, cookieJar())

    expect(payload).toContain(QUESTION)
    expect(payload).toContain('name="returnUrl" value="/"')
  })

  test('saves a choice posted with a return URL too long to go back to', async () => {
    const jar = cookieJar()
    const response = await choose('yes', jar, TOO_LONG_PATH)

    expect(response.statusCode).toBe(302)
    expect(response.headers.location).toBe('/')
    expect(jar.header()).toContain('cookie_preferences=analytics=yes&version=1')
  })

  test('saves nothing for a choice that is neither Accept nor Reject', async () => {
    const jar = cookieJar()
    const response = await choose('maybe', jar)

    expect(response.statusCode).toBe(302)
    expect(response.headers.location).toBe('/about?tab=1')
    expect(jar.has('cookie_preferences')).toBe(false)
  })

  test('rejects a choice posted without a CSRF token', async () => {
    const response = await server.inject({
      method: 'POST',
      url: '/cookies/banner',
      payload: { analytics: 'yes', returnUrl: '/' }
    })
    expect(response.statusCode).toBe(403)
    expect(setCookies(response).join()).not.toContain('cookie_preferences')
  })

  test('passes the choice to Google Tag Manager as consent', async () => {
    vi.stubEnv('ENVIRONMENT', 'dev')
    vi.stubEnv('GTM_ENABLED', 'true')
    vi.resetModules()
    const { createServer: createNonProdServer } = await import('../server.js')
    const gtmServer = await createNonProdServer()
    await gtmServer.initialize()
    try {
      const consentFor = async (cookie) =>
        consentOf(
          (
            await gtmServer.inject({
              method: 'GET',
              url: '/',
              headers: { cookie }
            })
          ).payload
        )
      expect(await consentFor('')).toBe('denied')
      expect(
        await consentFor('cookie_preferences=analytics=no&version=1')
      ).toBe('denied')
      expect(
        await consentFor('cookie_preferences=analytics=yes&version=1')
      ).toBe('granted')
      expect(
        await consentFor('cookie_preferences=analytics=yes&version=0')
      ).toBe('denied')
    } finally {
      await gtmServer.stop({ timeout: 0 })
      vi.unstubAllEnvs()
      vi.resetModules()
    }
  })
})
