import { load } from 'js-yaml'

import { recordSampleErrors } from './record-sample-errors.mjs'

// Files the editor writes, kept here rather than on the disk.
const written = vi.hoisted(() => new Map())

vi.mock('node:fs', async (importOriginal) => {
  const fs = await importOriginal()
  const readFileSync = (file, ...options) =>
    written.get(String(file)) ?? fs.readFileSync(file, ...options)
  const writeFileSync = (file, text) => written.set(String(file), text)
  return {
    ...fs,
    readFileSync,
    writeFileSync,
    default: { ...fs, readFileSync, writeFileSync }
  }
})
vi.mock('./record-sample-errors.mjs', async (importOriginal) => ({
  ...(await importOriginal()),
  recordSampleErrors: vi.fn()
}))

const STARTING_MS = 60_000
const HEADING = 'home:heading'
const UNITS = 'common:units'
const REFUSED_TITLE = 'error-text:upload__page__title'
const JSON_TYPE = 'application/json'

const page = (id, state, toggle) => {
  const query = new URLSearchParams({ state, ...(toggle && { toggle }) })
  return `/preview/${id}?${query}`
}

// Each test asks the service for pages, which is slow when tests share a
// busy computer.
describe('the content editor’s server', { timeout: STARTING_MS }, () => {
  let server
  let address
  let logged

  beforeAll(async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    // As when the backend is not on this computer: the editor starts anyway.
    vi.mocked(recordSampleErrors).mockRejectedValue(new Error('No backend'))
    const { startEditor } = await import('./server.mjs')
    server = await startEditor({ record: true, port: 0 })
    expect(logged.mock.calls[0][0]).toContain(
      'the editor shows the ones last recorded. No backend'
    )
    address = `http://localhost:${server.address().port}`
  }, STARTING_MS)

  afterAll(() => new Promise((resolve) => server.close(resolve)))

  beforeEach(async () => {
    await act('discard')
    written.clear()
  })

  const get = async (path, headers) => {
    const response = await fetch(`${address}${path}`, { headers })
    return { status: response.status, body: await response.text() }
  }

  async function act(name, body = {}, type = JSON_TYPE) {
    const response = await fetch(`${address}/api/${name}`, {
      method: 'POST',
      headers: { 'content-type': type },
      body: JSON.stringify(body)
    })
    return { status: response.status, ...(await response.json()) }
  }

  const contents = async () => act('load')

  test('serves its own page, and its files', async () => {
    expect((await get('/')).body).toContain('<title>BNG content editor</title>')
    expect((await get('/editor/editor.js')).status).toBe(200)
  })

  test('lets no other site hold it in a frame', async () => {
    const { headers } = await fetch(`${address}/`)

    expect(headers.get('x-frame-options')).toBe('SAMEORIGIN')
  })

  test.each([
    '/editor/../server.mjs',
    '/editor/%2e%2e%2fserver.mjs',
    '/editor/none.js',
    '/api/load',
    '/api/save',
    '/nowhere',
    '/preview/nowhere?state=x',
    '/preview/home?state=x'
  ])('has nothing at %s', async (path) => {
    expect((await get(path)).status).toBe(404)
  })

  test('lists every page, with no changes to start with', async () => {
    const { views, files, changed } = await contents()

    expect(views.map(({ id }) => id)).toContain('upload-errors')
    expect(files.home.fields.heading.text).toBe('Home')
    expect(changed).toEqual([])
  })

  test.each([
    ['about:body', { text: 'Words' }],
    [HEADING, { blocks: [{ paragraph: 'Words' }] }]
  ])('keeps %s the kind of field it is', async (id, words) => {
    const { problems, changed } = await act('draft', { id, ...words })

    expect(problems).toEqual([expect.stringContaining('enter some words')])
    expect(changed).toEqual([])
  })

  test('shows a change on the page before it is saved', async () => {
    const answer = await act('draft', { id: HEADING, text: 'Start <here>' })

    expect(answer).toMatchObject({ problems: [], changed: [HEADING] })
    const { body } = await get(page('home', 'Signed out'))
    expect(body).toContain(
      '<span class="ce-field" data-ce="home:heading">Start &lt;here&gt;</span>'
    )
    expect(body).toContain('/editor/preview.css')
    expect(body).toContain(String.raw`"Start \u003chere>":"home:heading"`)
    expect(written.size).toBe(0)
  })

  test('shows a change to shared words on every page that has them', async () => {
    await act('draft', { id: 'layout:cookiesLink', text: 'Biscuits' })

    for (const path of [
      page('home', 'Signed out'),
      page('about', 'Page'),
      page('upload-errors', 'Several problems', 'One')
    ]) {
      expect((await get(path)).body).toContain('>Biscuits</span>')
    }
  })

  test('shows a new drop-out page heading on every problem', async () => {
    await act('draft', { id: REFUSED_TITLE, text: 'Try again' })
    const { views } = await contents()
    const { states } = views.find(({ id }) => id === 'upload-errors')
    const { shown } = await contents()
    const withHeading = shown[REFUSED_TITLE]['upload-errors'].states

    expect(withHeading.length).toBeGreaterThan(states.length)
    for (const [state, toggle] of withHeading) {
      const { body } = await get(page('upload-errors', state, toggle))
      expect(body).toContain('>Try again</span>')
    }
  })

  test('moves a link in the drop-out page’s words as it is typed', async () => {
    const id = 'error-text:upload__errors__REDLINE_OUTSIDE_ENGLAND__body'
    await act('draft', { id, text: 'Go [back](upload) and look' })

    const { body } = await get(
      page('upload-errors', 'REDLINE_OUTSIDE_ENGLAND', 'One')
    )

    expect(body).toMatch(/>Go <\/span>\s*<a[^>]*><span[^>]*>back<\/span><\/a>/)
  })

  test.each([
    [UNITS, 'units', '{units} has been removed, but the page needs it'],
    [UNITS, '{units} {more}', '{more} is not a value this page fills in'],
    [HEADING, ' ', 'Page heading: enter some words'],
    [HEADING, '[Home](/)', 'a link cannot go here'],
    [REFUSED_TITLE, '', 'enter some words'],
    [
      'error-text:upload__page__noErrorsBody',
      '[Back](nowhere)',
      'the link goes to (nowhere)'
    ]
  ])('refuses %s as "%s", and will not save it', async (id, text, problem) => {
    const { problems, changed } = await act('draft', { id, text })

    expect(problems.join()).toContain(problem)
    expect(changed).toEqual([])
    expect(await act('save')).toMatchObject({ status: 422 })
    expect(written.size).toBe(0)
  })

  test('refuses a block with no words', async () => {
    const { problems } = await act('draft', {
      id: 'home:signedOutBody',
      blocks: [{ paragraph: 'Words' }, { bullets: [] }]
    })

    expect(problems.join()).toContain('enter some words')
  })

  test('forgets words it refused when its page is loaded again', async () => {
    await act('draft', { id: UNITS, text: 'units' })
    await contents()

    expect(await act('save')).toMatchObject({ status: 200, files: [] })
  })

  test('undoes one change, and keeps the others', async () => {
    await act('draft', { id: HEADING, text: 'Start' })
    await act('draft', { id: REFUSED_TITLE, text: 'Try again' })

    const { entry, changed } = await act('undo', { id: HEADING })

    expect(entry.text).toBe('Home')
    expect(changed).toEqual([REFUSED_TITLE])
  })

  test('saves to the page’s own file only, and keeps its comments', async () => {
    await act('draft', { id: HEADING, text: 'Start: "here"' })
    await act('draft', {
      id: 'home:signedOutBody',
      blocks: [{ inset: 'Sign in' }]
    })

    const { files } = await act('save')

    expect(files).toEqual(['src/server/common/page-content/pages/home.yaml'])
    const [[file, text]] = written
    const { readFileSync } = await vi.importActual('node:fs')
    const before = readFileSync(file, 'utf8')
    const comments = (yaml) => yaml.match(/^\s*#.*$/gm)
    expect(comments(text)).toEqual(comments(before))
    expect(load(text).fields).toEqual({
      ...load(before).fields,
      heading: { ...load(before).fields.heading, text: 'Start: "here"' },
      signedOutBody: {
        ...load(before).fields.signedOutBody,
        blocks: [{ inset: 'Sign in' }]
      }
    })
    expect((await contents()).changed).toEqual([])
  })

  test('saves an error message by changing its own line only', async () => {
    await act('draft', { id: REFUSED_TITLE, text: 'Try again' })

    const { files } = await act('save')

    expect(files).toEqual(['src/server/common/error-text/error-text.yaml'])
    const [[file, text]] = written
    const { readFileSync } = await vi.importActual('node:fs')
    const before = readFileSync(file, 'utf8').split('\n')
    const changed = text.split('\n').filter((line, i) => line !== before[i])
    expect(changed).toEqual(['    title: Try again'])
  })

  test('saves a section heading on every problem under it', async () => {
    const { files } = await contents()
    const [key, { text }] = Object.entries(files['error-text'].fields).find(
      ([name, field]) =>
        name.endsWith('__subheading') && field.hint?.includes('places')
    )
    const id = `error-text:${key}`

    await act('draft', { id, text: 'New heading' })
    await act('save')

    const [[, saved]] = written
    const headings = Object.values(load(saved).upload.errors).map(
      ({ subheading }) => subheading
    )
    expect(headings).toContain('New heading')
    expect(headings).not.toContain(text)
  })

  test(
    'finds where words are shown again when two headings are made the same',
    async () => {
      const { files } = await contents()
      const [, first, second] = Object.entries(
        files['error-text'].fields
      ).filter(([name]) => name.endsWith('__subheading'))
      await act('draft', {
        id: `error-text:${second[0]}`,
        text: first[1].text
      })

      expect(await act('save')).toMatchObject({ status: 200 })

      const after = await contents()
      expect(after.files['error-text'].fields).not.toHaveProperty(second[0])
      expect(after.shown).not.toHaveProperty([`error-text:${second[0]}`])
    },
    STARTING_MS
  )

  test('says what it cannot do', async () => {
    expect(await act('draft', { id: 'home:none', text: 'x' })).toEqual({
      status: 404,
      error: 'No such field'
    })
    expect(await act('draft', { id: 'none', text: 'x' })).toMatchObject({
      status: 404
    })
    expect(await act('nothing')).toMatchObject({ status: 404 })
    expect(
      await act('draft', { id: HEADING, text: 'x'.repeat(1_000_001) })
    ).toMatchObject({ status: 413 })
  })

  test('takes requests from this computer’s own page only', async () => {
    expect(await act('discard', {}, 'text/plain')).toMatchObject({
      status: 400
    })

    const http = await import('node:http')
    const status = await new Promise((resolve) => {
      http.get(
        address,
        { headers: { host: 'example.com' } },
        ({ statusCode }) => resolve(statusCode)
      )
    })
    expect(status).toBe(403)
  })
})
