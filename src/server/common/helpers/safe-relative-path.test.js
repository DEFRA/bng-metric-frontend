import {
  MAX_RETURN_URL_LENGTH,
  isSafeRelativePath,
  isSafeReturnUrl,
  sameHostReferer
} from './safe-relative-path.js'

describe('isSafeRelativePath', () => {
  test.each(['/', '/about', '/projects/1/project-summary?tab=1#top'])(
    'allows the path %s in this service',
    (path) => {
      expect(isSafeRelativePath(path)).toBe(true)
    }
  )

  test.each([
    ['another site, protocol-relative', '//evil.example/path'],
    ['another site, with a backslash', String.raw`/\evil.example`],
    ['a tab, which browsers strip', '/\t/evil.example'],
    ['a DEL character', '/about\u007f'],
    ['an absolute URL', 'https://evil.example/'],
    ['a relative path', 'about'],
    ['an empty string', ''],
    ['not a string', undefined]
  ])('refuses %s', (_, path) => {
    expect(isSafeRelativePath(path)).toBe(false)
  })
})

describe('isSafeReturnUrl', () => {
  const pathOfLength = (length) => `/${'a'.repeat(length - 1)}`

  test('allows a path in this service as long as a return URL may be', () => {
    expect(isSafeReturnUrl(pathOfLength(MAX_RETURN_URL_LENGTH))).toBe(true)
  })

  test.each([
    [
      'a path longer than a return URL may be',
      pathOfLength(MAX_RETURN_URL_LENGTH + 1)
    ],
    ['another site', '//evil.example/path'],
    ['not a string', undefined]
  ])('refuses %s', (_, path) => {
    expect(isSafeReturnUrl(path)).toBe(false)
  })
})

describe('sameHostReferer', () => {
  const HOST = 'localhost:3000'
  const requestFrom = (referer) => ({ headers: { host: HOST, referer } })

  test('gives the referrer on the same host as a URL', () => {
    const referer = sameHostReferer(
      requestFrom(`http://${HOST}/projects?page=2`)
    )

    expect(referer?.pathname).toBe('/projects')
    expect(referer?.search).toBe('?page=2')
  })

  test.each([
    ['no referrer', undefined],
    ['a referrer on another site', 'https://evil.example/projects'],
    ['a referrer that is not a URL', 'not a url']
  ])('gives null for %s', (_, referer) => {
    expect(sameHostReferer(requestFrom(referer))).toBeNull()
  })
})
