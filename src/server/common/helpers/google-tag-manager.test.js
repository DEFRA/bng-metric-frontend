import { config } from '../../../config/config.js'
import {
  googleAnalyticsCookieClearScript,
  isGoogleTagManagerEnabled
} from './google-tag-manager.js'

describe('non-production Google Tag Manager', () => {
  const originalEnvironment = config.get('environment')
  const originalEnabled = config.get('googleTagManager.enabled')

  afterEach(() => {
    config.set('environment', originalEnvironment)
    config.set('googleTagManager.enabled', originalEnabled)
  })

  test.each(['local', 'dev', 'test', 'ext-test', 'perf-test'])(
    'enables the container in %s',
    (environment) => {
      config.set('environment', environment)
      config.set('googleTagManager.enabled', true)
      expect(isGoogleTagManagerEnabled()).toBe(true)
    }
  )

  test.each(['prod', 'production', '', 'unknown'])(
    'does not enable the container in %j even when GTM_ENABLED is true',
    (environment) => {
      config.set('environment', environment)
      config.set('googleTagManager.enabled', true)
      expect(isGoogleTagManagerEnabled()).toBe(false)
    }
  )

  test('can disable the container in non-prod', () => {
    config.set('environment', 'dev')
    config.set('googleTagManager.enabled', false)
    expect(isGoogleTagManagerEnabled()).toBe(false)
  })
})

describe('removing Google Analytics cookies (BMD-568 BR5)', () => {
  const EXPIRED = '=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/'

  /**
   * Run the script on a page at the host, with the cookies, and return what
   * it writes to document.cookie.
   */
  function clearOn(hostname, cookies) {
    const writes = []
    const document = {
      get cookie() {
        return cookies
      },
      set cookie(value) {
        writes.push(value)
      }
    }
    // The script is a static string that the page runs inline.
    // eslint-disable-next-line no-new-func
    new Function('document', 'location', googleAnalyticsCookieClearScript)(
      document,
      { hostname }
    )
    return writes
  }

  test('expires each GA cookie on the host and on every parent domain', () => {
    const writes = clearOn(
      'calculate.biodiversity.example.gov.uk',
      '_ga=GA1.1.1; session=abc; _ga_TEST123=GS1.1; crumb=xyz; _gid=GA1.1.2'
    )

    const domains = [
      '',
      ';domain=.calculate.biodiversity.example.gov.uk',
      ';domain=.biodiversity.example.gov.uk',
      ';domain=.example.gov.uk',
      ';domain=.gov.uk'
    ]
    expect(writes).toEqual(
      ['_ga', '_ga_TEST123', '_gid'].flatMap((name) =>
        domains.map((domain) => `${name}${EXPIRED}${domain}`)
      )
    )
  })

  test('leaves every other cookie alone', () => {
    const writes = clearOn(
      'localhost',
      'session=abc; crumb=xyz; cookie_preferences=analytics=no&version=1; my_ga=1'
    )
    expect(writes).toEqual([])
  })
})
