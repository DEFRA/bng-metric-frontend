import {
  COOKIE_POLICY_VERSION,
  areAnalyticsCookiesAccepted,
  cookiePreferencesStateOptions,
  cookiePreferencesValue,
  readCookiePreferences
} from './cookie-preferences.js'

const ONE_YEAR_MS = 365 * 24 * 60 * 60 * 1000

const requestWith = (saved) => ({ state: { cookie_preferences: saved } })

describe('cookie preferences', () => {
  test('saves the choice with the current cookie policy version (BR3)', () => {
    expect(cookiePreferencesValue(true)).toEqual({
      analytics: 'yes',
      version: String(COOKIE_POLICY_VERSION)
    })
    expect(cookiePreferencesValue(false)).toEqual({
      analytics: 'no',
      version: String(COOKIE_POLICY_VERSION)
    })
  })

  test('keeps the cookie to the service, server-only, for a year (BR3)', () => {
    expect(cookiePreferencesStateOptions).toMatchObject({
      ttl: ONE_YEAR_MS,
      path: '/',
      isHttpOnly: true,
      encoding: 'form'
    })
    expect(cookiePreferencesStateOptions).not.toHaveProperty('domain')
  })

  test.each([
    ['accepted', { analytics: 'yes', version: '1' }, true],
    ['rejected', { analytics: 'no', version: '1' }, false]
  ])('reads a choice of %s analytics cookies', (_, saved, analytics) => {
    expect(readCookiePreferences(requestWith(saved))).toEqual({
      analytics,
      isStale: false
    })
    expect(areAnalyticsCookiesAccepted(requestWith(saved))).toBe(analytics)
  })

  test.each([
    ['no request', undefined],
    ['no cookies', {}],
    ['no cookie', { state: {} }],
    ['a cookie that is not a choice', requestWith('yes')]
  ])('reads %s as no choice', (_, request) => {
    expect(readCookiePreferences(request)).toEqual({
      analytics: null,
      isStale: false
    })
    expect(areAnalyticsCookiesAccepted(request)).toBe(false)
  })

  test.each([
    [
      'an older cookie policy version (BR4)',
      { analytics: 'yes', version: '0' }
    ],
    ['no version', { analytics: 'yes' }],
    ['an unknown choice', { analytics: 'maybe', version: '1' }]
  ])('reads a choice for %s as no choice, to clear', (_, saved) => {
    expect(readCookiePreferences(requestWith(saved))).toEqual({
      analytics: null,
      isStale: true
    })
    expect(areAnalyticsCookiesAccepted(requestWith(saved))).toBe(false)
  })
})

describe('cookie preferences in production', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  test('is a Secure cookie where the session cookie is (BR3)', async () => {
    vi.stubEnv('SESSION_COOKIE_SECURE', 'true')
    vi.resetModules()
    const { cookiePreferencesStateOptions: options } =
      await import('./cookie-preferences.js')
    expect(options.isSecure).toBe(true)
  })
})
