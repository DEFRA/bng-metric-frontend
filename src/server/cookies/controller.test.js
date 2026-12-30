import { createServer } from '../server.js'
import { primeCrumb } from '../common/test-helpers/csrf.js'
import { statusCodes } from '../common/constants.js'
import { MAX_RETURN_URL_LENGTH } from '../common/helpers/safe-relative-path.js'
import { all, parseHtml, text } from '../test-helpers/parse-html.js'

const HOST = 'localhost:3000'
const SAVED = 'You’ve set your cookie preferences.'
const GO_BACK = 'Go back to the page you were looking at'
const NO_CHOICE_ERROR = 'Select yes if you want to accept analytics cookies'

/** The cookies a response sets, as the browser would keep them. */
function setCookies(response) {
  const header = response.headers['set-cookie'] ?? []
  return Array.isArray(header) ? header : [header]
}

function cookieJar(initial = {}) {
  const jar = new Map(Object.entries(initial))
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
    value(name) {
      return jar.get(name)
    },
    header() {
      return [...jar].map(([name, value]) => `${name}=${value}`).join('; ')
    }
  }
}

const checkedValues = (document) =>
  all(document, 'input[name="analytics"]:checked').map((input) =>
    input.getAttribute('value')
  )

const cellsOf = (document, testId) =>
  all(document, `[data-testid="${testId}"] tbody tr`).map((row) =>
    all(row, 'td')
      .map((cell) => cell.textContent.trim())
      .join(' | ')
  )

// An address longer than the longest return URL the page keeps.
const TOO_LONG_PATH = `/projects?q=${'a'.repeat(MAX_RETURN_URL_LENGTH)}`

const consentOf = (payload) =>
  payload.match(/analytics_storage:'(granted|denied)'/)?.[1] ?? null

async function getFrom(server, jar, headers = {}) {
  const response = await server.inject({
    method: 'GET',
    url: '/cookies',
    headers: { host: HOST, ...headers, cookie: jar.header() }
  })
  jar.keep(response)
  return { response, document: parseHtml(response.payload) }
}

async function saveTo(server, jar, payload) {
  const { token, cookie } = await primeCrumb(server)
  jar.set('crumb', cookie.split('=')[1])
  const response = await server.inject({
    method: 'POST',
    url: '/cookies',
    payload: { crumb: token, ...payload },
    headers: { host: HOST, cookie: jar.header() }
  })
  jar.keep(response)
  return response
}

describe('cookies page (BMD-1145)', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  const get = (jar, headers) => getFrom(server, jar, headers)
  const save = (jar, payload) => saveTo(server, jar, payload)

  describe('GET', () => {
    test('opens without signing in, with the cookies the service sets', async () => {
      const { response, document } = await get(cookieJar())

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(text(document, 'title')).toContain('Cookies')
      expect(text(document, 'h1')).toBe(
        'Cookies on ‘Calculate biodiversity net gain’'
      )
      expect(cellsOf(document, 'essential-cookies')).toEqual([
        'session | Confirms you’re signed in while you use the service | 4 hours',
        'crumb | Helps keep your information secure when you submit forms | When the browser closes',
        'cookie_preferences | Saves your cookie consent preferences and remembers that you’ve set them | 1 year'
      ])
      expect(cellsOf(document, 'analytics-cookies')).toEqual([
        '_ga | Identifies your browser so we can distinguish unique visitors | 2 years',
        '_ga_* | Stores session state for Google Analytics | 2 years'
      ])
    })

    test('does not list _gid, which Google Analytics 4 does not set', async () => {
      const { document } = await get(cookieJar())

      expect(text(document, '[data-testid="analytics-cookies"]')).not.toContain(
        '_gid'
      )
    })

    test('asks the question with a Save cookie settings button, in a form with a crumb', async () => {
      const { document } = await get(cookieJar())
      const form = document.querySelector('form[action="/cookies"]')

      expect(form.getAttribute('method')).toBe('post')
      expect(
        form.querySelector('input[name="crumb"]').getAttribute('value')
      ).toBeTruthy()
      expect(text(form, 'legend').trim()).toBe(
        'Do you want to accept analytics cookies?'
      )
      expect(
        all(form, 'input[name="analytics"]').map((input) =>
          input.getAttribute('value')
        )
      ).toEqual(['yes', 'no'])
      expect(text(form, 'button').trim()).toBe('Save cookie settings')
    })

    test('selects neither radio with no cookie choice saved', async () => {
      const { document } = await get(cookieJar())

      expect(checkedValues(document)).toEqual([])
    })

    test.each([
      ['yes', ['yes']],
      ['no', ['no']]
    ])('selects the saved choice, analytics=%s', async (analytics, checked) => {
      const { document } = await get(
        cookieJar({ cookie_preferences: `analytics=${analytics}&version=1` })
      )

      expect(checkedValues(document)).toEqual(checked)
    })

    test('selects neither radio for a choice saved for an older cookie policy', async () => {
      const { document } = await get(
        cookieJar({ cookie_preferences: 'analytics=yes&version=0' })
      )

      expect(checkedValues(document)).toEqual([])
    })

    test('shows no cookie banner and no success banner', async () => {
      const { document } = await get(cookieJar())

      expect(all(document, '.govuk-cookie-banner')).toHaveLength(0)
      expect(all(document, '[data-testid="cookies-saved"]')).toHaveLength(0)
    })

    test('creates no session on a plain visit', async () => {
      const jar = cookieJar()
      await get(jar)

      expect(jar.has('session')).toBe(false)
    })

    test('links to the cookies page from the footer, between Privacy and Accessibility statement', async () => {
      const { document } = await get(cookieJar())
      const links = all(document, '.govuk-footer__inline-list a').map(
        (link) => `${link.textContent.trim()} ${link.getAttribute('href')}`
      )

      expect(links).toEqual([
        'Privacy https://www.gov.uk/help/privacy-notice',
        'Cookies /cookies',
        'Accessibility statement https://www.gov.uk/help/accessibility-statement'
      ])
      expect(
        document
          .querySelector('.govuk-footer__inline-list a[href="/cookies"]')
          .getAttribute('target')
      ).toBeNull()
    })
  })

  describe('POST', () => {
    test.each([
      ['yes', 'analytics=yes&version=1'],
      ['no', 'analytics=no&version=1']
    ])(
      'saves %s as the cookie banner does, and returns to the page with a success banner',
      async (analytics, saved) => {
        const jar = cookieJar()
        const response = await save(jar, { analytics })

        expect(response.statusCode).toBe(statusCodes.redirect)
        expect(response.headers.location).toBe('/cookies')
        const preferences = setCookies(response).find((c) =>
          c.startsWith('cookie_preferences=')
        )
        expect(preferences).toContain(`cookie_preferences=${saved}`)
        expect(preferences).toContain('HttpOnly')
        expect(preferences).toMatch(/Max-Age=31536000/)

        const { document } = await get(jar)
        expect(text(document, '[data-testid="cookies-saved"]')).toContain(SAVED)
        expect(checkedValues(document)).toEqual([analytics])
      }
    )

    test('shows the success banner once', async () => {
      const jar = cookieJar()
      await save(jar, { analytics: 'yes' })
      await get(jar)

      const { document } = await get(jar)
      expect(all(document, '[data-testid="cookies-saved"]')).toHaveLength(0)
    })

    test('with no choice, shows the error and saves nothing', async () => {
      const jar = cookieJar()
      const response = await save(jar, { returnUrl: '/about' })
      const document = parseHtml(response.payload)

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(text(document, 'title')).toContain('Error: Cookies')
      expect(text(document, '.govuk-error-summary__title').trim()).toBe(
        'There is a problem'
      )
      expect(
        document
          .querySelector('.govuk-error-summary__list a')
          .getAttribute('href')
      ).toBe('#analytics')
      expect(text(document, '.govuk-error-summary__list').trim()).toBe(
        NO_CHOICE_ERROR
      )
      expect(text(document, '#analytics-error')).toContain(NO_CHOICE_ERROR)
      expect(
        document.querySelector('input[name="returnUrl"]').getAttribute('value')
      ).toBe('/about')
      expect(jar.has('cookie_preferences')).toBe(false)
    })

    test('with neither Yes nor No, shows the error and saves nothing', async () => {
      const jar = cookieJar()
      const response = await save(jar, { analytics: 'maybe' })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(response.payload).toContain(NO_CHOICE_ERROR)
      expect(jar.has('cookie_preferences')).toBe(false)
    })

    test('saves a choice sent with a field the form does not have', async () => {
      const jar = cookieJar()
      const response = await save(jar, { analytics: 'yes', extra: 'x' })

      expect(response.statusCode).toBe(statusCodes.redirect)
      expect(jar.has('cookie_preferences')).toBe(true)
    })

    test('is refused without a crumb', async () => {
      const response = await server.inject({
        method: 'POST',
        url: '/cookies',
        payload: { analytics: 'yes' }
      })

      expect(response.statusCode).toBe(statusCodes.forbidden)
    })
  })

  describe('Go back to the page you were looking at', () => {
    async function openFrom(referer) {
      const jar = cookieJar()
      const headers = referer ? { referer } : {}
      const { document } = await get(jar, headers)
      const returnUrl =
        document
          .querySelector('input[name="returnUrl"]')
          ?.getAttribute('value') ?? undefined
      await save(jar, { analytics: 'no', returnUrl })
      return (await get(jar)).document
    }

    test('links back to the page in the service the cookies page was opened from', async () => {
      const document = await openFrom(`http://${HOST}/projects?page=2`)

      expect(text(document, '[data-testid="cookies-saved"] a')).toBe(GO_BACK)
      expect(
        document
          .querySelector('[data-testid="cookies-saved"] a')
          .getAttribute('href')
      ).toBe('/projects?page=2')
    })

    test.each([
      ['opened directly', undefined],
      ['opened from another site', 'https://evil.example/projects'],
      ['opened from the cookies page itself', `http://${HOST}/cookies`],
      ['a referrer that is not a URL', 'not a url'],
      [
        'opened from a page with a too-long address',
        `http://${HOST}${TOO_LONG_PATH}`
      ]
    ])('has no link back when %s', async (_, referer) => {
      const document = await openFrom(referer)

      expect(text(document, '[data-testid="cookies-saved"]')).toContain(SAVED)
      expect(all(document, '[data-testid="cookies-saved"] a')).toHaveLength(0)
    })

    test.each([
      ['another site', '//evil.example/'],
      ['a backslash path', '/\\evil.example'],
      ['the cookies page', '/cookies'],
      ['a too-long address', TOO_LONG_PATH]
    ])('ignores a posted return URL to %s', async (_, returnUrl) => {
      const jar = cookieJar()
      const response = await save(jar, { analytics: 'yes', returnUrl })
      expect(response.statusCode).toBe(statusCodes.redirect)
      const { document } = await get(jar)

      expect(text(document, '[data-testid="cookies-saved"]')).toContain(SAVED)
      expect(all(document, '[data-testid="cookies-saved"] a')).toHaveLength(0)
    })
  })
})

// Google Tag Manager is off in tests by default, so the page carries no
// consent at all. Here it is on, to check the consent the page passes to it.
describe('cookies page with Google Tag Manager (BMD-1145)', () => {
  let gtmServer

  beforeAll(async () => {
    vi.stubEnv('ENVIRONMENT', 'dev')
    vi.stubEnv('GTM_ENABLED', 'true')
    vi.resetModules()
    const { createServer: createGtmServer } = await import('../server.js')
    gtmServer = await createGtmServer()
    await gtmServer.initialize()
  })

  afterAll(async () => {
    await gtmServer.stop({ timeout: 0 })
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  test.each([
    ['yes', 'no', 'denied'],
    ['no', 'yes', 'granted']
  ])(
    'changes a saved %s to %s, and passes the new choice to Google Tag Manager',
    async (before, after, consent) => {
      const jar = cookieJar({
        cookie_preferences: `analytics=${before}&version=1`
      })
      expect(consentOf((await getFrom(gtmServer, jar)).response.payload)).toBe(
        before === 'yes' ? 'granted' : 'denied'
      )

      const response = await saveTo(gtmServer, jar, { analytics: after })
      expect(response.statusCode).toBe(statusCodes.redirect)

      const { response: page, document } = await getFrom(gtmServer, jar)
      expect(jar.value('cookie_preferences')).toBe(
        `analytics=${after}&version=1`
      )
      expect(checkedValues(document)).toEqual([after])
      expect(consentOf(page.payload)).toBe(consent)
    }
  )
})

describe('cookies page with a different session length (BMD-1145)', () => {
  const NINETY_MINUTES_SECONDS = 90 * 60
  let shortSessionServer

  beforeAll(async () => {
    vi.stubEnv('SESSION_TTL_SECONDS', String(NINETY_MINUTES_SECONDS))
    vi.resetModules()
    const { createServer: createShortSessionServer } =
      await import('../server.js')
    shortSessionServer = await createShortSessionServer()
    await shortSessionServer.initialize()
  })

  afterAll(async () => {
    await shortSessionServer.stop({ timeout: 0 })
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  test('gives the session cookie the lifetime the service sets', async () => {
    const { document } = await getFrom(shortSessionServer, cookieJar())

    expect(cellsOf(document, 'essential-cookies')[0]).toMatch(/\| 90 minutes$/)
  })
})

// The page is public but runs the session scheme ('try' mode), so a live
// session shows the signed-in header and is never cached, and an expired one
// is ended before the header is drawn, not shown as still signed in.
describe('cookies page with a signed-in session (BMD-1145)', () => {
  const SEED_SESSION_PATH = '/_test/seed-session'
  const SECONDS_PER_DAY = 24 * 60 * 60
  const MS_PER_SECOND = 1000
  // A past exp, and no refresh token, so the silent refresh cannot renew it
  // and makes no network call.
  const EXPIRED_EXP_SECONDS = 1
  const SIGN_OUT = 'href="/auth/logout"'

  let sessionServer

  beforeAll(async () => {
    sessionServer = await createServer()
    sessionServer.route({
      method: 'GET',
      path: SEED_SESSION_PATH,
      options: { auth: false },
      handler(request, h) {
        const exp =
          request.query.state === 'live'
            ? Math.floor(Date.now() / MS_PER_SECOND) + SECONDS_PER_DAY
            : EXPIRED_EXP_SECONDS
        request.yar.set('auth', {
          user: { sub: 'user-1', exp },
          idToken: 'id-token'
        })
        return h.response('seeded')
      }
    })
    await sessionServer.initialize()
  })

  afterAll(async () => {
    await sessionServer.stop({ timeout: 0 })
  })

  async function signedInJar(state) {
    const jar = cookieJar()
    jar.keep(
      await sessionServer.inject({
        method: 'GET',
        url: `${SEED_SESSION_PATH}?state=${state}`
      })
    )
    return jar
  }

  const requests = [
    [
      'GET',
      statusCodes.ok,
      async (jar) => (await getFrom(sessionServer, jar)).response
    ],
    [
      'POST with no choice',
      statusCodes.badRequest,
      (jar) => saveTo(sessionServer, jar, {})
    ]
  ]

  test.each(requests)(
    '%s with a live session shows the signed-in header and is not cached',
    async (_, status, send) => {
      const response = await send(await signedInJar('live'))

      expect(response.statusCode).toBe(status)
      expect(response.payload).toContain(SIGN_OUT)
      expect(response.headers['cache-control']).toBe('no-store')
    }
  )

  test.each(requests)(
    '%s with an expired session ends it and shows the signed-out header',
    async (_, status, send) => {
      const jar = await signedInJar('expired')
      const response = await send(jar)

      expect(response.statusCode).toBe(status)
      expect(response.payload).not.toContain(SIGN_OUT)
      expect(response.headers['cache-control']).not.toBe('no-store')

      // Ended, not just hidden: the next page has no signed-in user either.
      const { response: next } = await getFrom(sessionServer, jar)
      expect(next.payload).not.toContain(SIGN_OUT)
    }
  )
})
