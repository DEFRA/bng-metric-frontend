// The editor against the service: every page is drawn twice, once by the
// service alone and once by the editor.

const DRAWING_MS = 120_000

/** What differs each time a page is drawn. */
const steady = (html) =>
  html
    .replaceAll(/nonce="[^"]*"/g, '')
    .replaceAll(/(name="crumb"[^>]*value)="[^"]*"/g, '$1')
    .replaceAll(/(name="csrf-token" content)="[^"]*"/g, '$1')
    .replaceAll(/<meta http-equiv="refresh"[^>]*>/g, '')

const nameOf = ({ id, state, toggle }) =>
  [id, state, toggle].filter(Boolean).join(', ')

async function drawAll(views, draw) {
  const pages = {}
  for (const [id, view] of Object.entries(views)) {
    for (const [state, example] of Object.entries(view.states)) {
      for (const toggle of view.toggle?.values ?? [undefined]) {
        const page = await draw({ id, state, toggle, example })
        pages[nameOf({ id, state, toggle })] = page
      }
    }
  }
  return pages
}

describe('the views of the content editor', () => {
  let service
  let preview
  let contents
  let fromService
  let fromEditor
  let shown

  beforeAll(async () => {
    // The service alone, with nothing of the editor's in it.
    service = await import('./service.mjs')
    const alone = await import('./views.mjs')
    fromService = await drawAll(alone.views, ({ toggle, example }) =>
      service.drawPage(
        typeof example === 'function' ? example(toggle) : example
      )
    )

    vi.resetModules()
    contents = await import('./contents.mjs')
    preview = await import('./preview.mjs')
    fromEditor = await drawAll(preview.views, ({ id, state, toggle }) =>
      preview.drawState(id, state, toggle, { mark: false })
    )
    shown = await preview.whereShown()
  }, DRAWING_MS)

  test('every page is exactly as the service draws it', () => {
    const different = Object.keys(fromService).filter(
      (name) => steady(fromService[name].html) !== steady(fromEditor[name].html)
    )

    expect(different).toEqual([])
  })

  test('every page is drawn, not sent elsewhere', () => {
    const empty = Object.entries(fromEditor)
      .filter(([, { html }]) => !html.includes('<main'))
      .map(([name]) => name)

    expect(empty).toEqual([])
  })

  // A field no page shows is one no page uses, or one its page needs an
  // example of in views.mjs. The message names each, as "file: field".
  test('every field of every content file is on a page', () => {
    const explained = Object.values(preview.views).flatMap(({ extra = {} }) =>
      Object.keys(extra)
    )
    const unused = Object.entries(contents.currentFiles()).flatMap(
      ([file, { fields }]) =>
        Object.keys(fields)
          .filter((key) => !shown[`${file}:${key}`])
          .filter((key) => !explained.includes(`${file}:${key}`))
          .map((key) => `${file}: ${key}`)
    )

    expect(unused, 'content no page shows').toEqual([])
  })

  test('every content file a view lists is there', () => {
    const files = Object.keys(contents.currentFiles())

    for (const view of Object.values(preview.views)) {
      expect(files).toEqual(expect.arrayContaining(view.contents))
    }
  })

  test('the drop-out page’s heading is the same field for every problem', () => {
    const { states } = shown['error-text:upload__page__title']['upload-errors']
    const problems = new Set(states.map(([state]) => state))

    expect(problems.size).toBeGreaterThan(1)
  })

  test('each problem on the drop-out page is named by its words', () => {
    const states = preview.statesOf(preview.views['upload-errors'])
    const parcels = states.find(({ name }) => name === 'PARCEL_OVERLAPS')

    expect(parcels.label).toContain('(PARCEL_OVERLAPS)')
    expect(parcels.group).toBeTruthy()
    expect(parcels.note).toContain('example file')
  })
})
