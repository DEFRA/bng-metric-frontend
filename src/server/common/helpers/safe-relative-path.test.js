import { isSafeRelativePath } from './safe-relative-path.js'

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
