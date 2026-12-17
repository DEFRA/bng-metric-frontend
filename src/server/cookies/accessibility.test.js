// @vitest-environment happy-dom
/* global DOMParser */
import { createServer } from '../server.js'
import { primeCrumb } from '../common/test-helpers/csrf.js'
import { loadPage } from '../test-helpers/load-page.js'
import { runAxeChecks } from '../test-helpers/axe-helper.js'
import { assertLayoutLandmarks } from '../test-helpers/assert-landmarks.js'
import { statusCodes } from '../common/constants.js'

/** The cookies a response sets, as a Cookie header. */
function cookieHeader(response) {
  const header = response.headers['set-cookie'] ?? []
  return (Array.isArray(header) ? header : [header])
    .map((cookie) => cookie.split(';')[0])
    .join('; ')
}

describe('Cookies page accessibility checks', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  async function post(payload) {
    const { token, cookie } = await primeCrumb(server)
    return server.inject({
      method: 'POST',
      url: '/cookies',
      payload: { crumb: token, ...payload },
      headers: { cookie }
    })
  }

  it('should have no HTML accessibility issues with no choice saved', async () => {
    const { document } = await loadPage({ requestUrl: '/cookies', server })

    assertLayoutLandmarks(document)
    await runAxeChecks(document.documentElement)
  })

  it('should have no HTML accessibility issues with the success banner', async () => {
    const saved = await post({ analytics: 'yes', returnUrl: '/about' })
    const { document } = await loadPage({
      requestUrl: '/cookies',
      server,
      headers: { cookie: cookieHeader(saved) }
    })

    expect(
      document.querySelector('[data-testid="cookies-saved"] a')
    ).not.toBeNull()
    assertLayoutLandmarks(document)
    await runAxeChecks(document.documentElement)
  })

  it('should have no HTML accessibility issues with the error', async () => {
    const response = await post({})
    expect(response.statusCode).toBe(statusCodes.badRequest)
    const document = new DOMParser().parseFromString(
      response.result,
      'text/html'
    )

    expect(document.querySelector('.govuk-error-summary')).not.toBeNull()
    assertLayoutLandmarks(document)
    await runAxeChecks(document.documentElement)
  })
})
