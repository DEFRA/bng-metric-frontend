// @vitest-environment jsdom

import { createServer } from '../../server.js'
import { statusCodes } from '../constants.js'
import { primeCrumb } from '../test-helpers/csrf.js'
import { runAxeChecks } from '../../test-helpers/axe-helper.js'
import { loadPage } from '../../test-helpers/load-page.js'
import { all, parseHtml } from '../../test-helpers/parse-html.js'
import { wreck } from './wreck-client.js'

vi.mock('./wreck-client.js', () => ({
  wreck: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    put: vi.fn(),
    delete: vi.fn()
  }
}))

const PROJECT_ID = '11111111-1111-4111-8111-111111111111'
const OTHER_PROJECT_ID = '22222222-2222-4222-8222-222222222222'

const auth = {
  strategy: 'session',
  credentials: {
    sub: 'test-user',
    email: 'test@example.com',
    roles: ['aaa-bbb:bng completer:3']
  }
}

const feature = (retentionCategory) => ({
  featureId: `feature-${retentionCategory}`,
  ref: `R-${retentionCategory}`,
  retentionCategory,
  units: 1,
  sizeMetres: 100,
  sizeSquareMetres: 100,
  proposed: {}
})
const allCategories = ['Retained', 'Enhanced', 'Created'].map(feature)

const project = {
  name: 'Riverbank restoration',
  baseline: {
    habitats: [feature()],
    hedgerows: [feature()],
    watercourses: [feature()],
    units: {}
  },
  postIntervention: {
    habitats: allCategories,
    hedgerows: allCategories,
    watercourses: allCategories,
    units: {}
  }
}

const BASELINE_PAGES = [
  'area-baseline',
  'hedgerows-baseline',
  'watercourses-baseline-summary'
]
const POST_INTERVENTION_PAGES = [
  'area-post-intervention',
  'hedgerows-post-intervention',
  'watercourses-post-intervention'
]
const TABLES = [
  ...BASELINE_PAGES.map((page) => ({
    page,
    table: page,
    hash: 'habitat-details'
  })),
  ...POST_INTERVENTION_PAGES.flatMap((page) =>
    ['retained', 'enhanced', 'created'].map((tab) => ({
      page,
      table: `${page}-${tab}`,
      hash: tab
    }))
  )
]
const [AREA_BASELINE] = TABLES
// Two columns: the key a choice is saved by, and the heading the user sees.
const HIDDEN = 'distinctiveness'
const HIDDEN_HEADING = 'Distinctiveness'
const ALSO_HIDDEN = 'units'
const ALSO_HIDDEN_HEADING = 'Units'

const cookiesOf = (response) =>
  [response.headers['set-cookie']].flat().filter(Boolean)

describe('showing and hiding table columns (BMD-1253)', () => {
  let server
  let cookies
  let crumb

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  beforeEach(async () => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: { project }
    })
    cookies = new Map()
    crumb = (await primeCrumb(server)).token
    cookies.set('crumb', crumb)
  })

  const cookieHeader = () =>
    [...cookies].map(([name, value]) => `${name}=${value}`).join('; ')

  /** A request that keeps its cookies, and so its session, as a browser does. */
  async function send(options) {
    const response = await server.inject({
      auth,
      ...options,
      headers: { cookie: cookieHeader() }
    })
    for (const cookie of cookiesOf(response)) {
      const [name, ...value] = cookie.split(';')[0].split('=')
      cookies.set(name, value.join('='))
    }
    return response
  }

  const pageUrl = (page, projectId = PROJECT_ID) =>
    `/projects/${projectId}/${page}`

  /** What the user sees of one table and its panel. */
  async function view({ page, table }, projectId) {
    const { result, statusCode } = await send({
      method: 'GET',
      url: pageUrl(page, projectId)
    })
    expect(statusCode).toBe(statusCodes.ok)
    const document = parseHtml(result)
    const panel = document.getElementById(`column-filter-${table}`)
    const filter = panel.closest('[data-column-filter]')
    const boxes = all(panel, 'input[name="columns"]')
    const values = (elements) =>
      elements.map((element) => element.getAttribute('value'))
    const cellCounts = all(filter, 'tr').map((row) => all(row, 'th, td').length)
    return {
      columns: all(filter, 'thead th').map((th) => th.textContent),
      cellCounts: [...new Set(cellCounts)],
      choices: values(boxes),
      choiceNames: all(panel, '.govuk-checkboxes__label').map((label) =>
        label.textContent.trim()
      ),
      ticked: values(boxes.filter((box) => box.hasAttribute('checked'))),
      tags: values(all(panel, 'button[name="show"]')),
      hasHiddenSection: panel.textContent.includes('Hidden columns'),
      hasClear: all(panel, 'button[name="clear"]').length > 0,
      expanded: filter
        .querySelector('[data-column-filter-toggle]')
        .getAttribute('aria-expanded'),
      crumbs: values(all(panel, 'input[name="crumb"]')),
      text: panel.textContent
    }
  }

  const submit = ({ page, table }, choice, projectId) =>
    send({
      method: 'POST',
      url: pageUrl(page, projectId),
      payload: { crumb, table, ...choice }
    })

  /** Untick the named columns and select "Show / hide". */
  async function hide(target, names, projectId) {
    const { choices } = await view(target, projectId)
    return submit(
      target,
      {
        apply: 'true',
        columns: choices.filter((name) => !names.includes(name))
      },
      projectId
    )
  }

  describe.each(TABLES)('$table', (target) => {
    test('shows every column at first, with the panel closed', async () => {
      const seen = await view(target)

      expect(seen.columns[0]).toBe('Ref')
      expect(seen.choiceNames).toEqual(seen.columns.slice(1))
      expect(seen.ticked).toEqual(seen.choices)
      expect(seen.expanded).toBe('false')
      expect(seen.hasHiddenSection).toBe(false)
      expect(seen.hasClear).toBe(false)
      expect(seen.text).toContain('Habitat reference (Ref) is always shown')
    })

    test('hides the unticked columns, and returns to the table', async () => {
      const before = await view(target)

      const response = await hide(target, [HIDDEN, ALSO_HIDDEN])
      const after = await view(target)

      expect(response.statusCode).toBe(statusCodes.redirect)
      expect(response.headers.location).toBe(
        `${pageUrl(target.page)}#${target.hash}`
      )
      expect(after.columns).toEqual(
        before.columns.filter(
          (name) => ![HIDDEN_HEADING, ALSO_HIDDEN_HEADING].includes(name)
        )
      )
      expect(after.cellCounts).toEqual([after.columns.length])
      expect(after.tags).toEqual([ALSO_HIDDEN, HIDDEN])
      expect(after.ticked).toEqual(
        before.choices.filter((key) => ![HIDDEN, ALSO_HIDDEN].includes(key))
      )
      expect(after.choices).toEqual(before.choices)
    })

    test('hides nothing in any other table', async () => {
      await hide(target, [HIDDEN])

      for (const other of TABLES.filter(
        ({ table }) => table !== target.table
      )) {
        expect((await view(other)).tags).toEqual([])
      }
    })
  })

  test('shows one column again, in its place, and keeps the others hidden', async () => {
    const before = await view(AREA_BASELINE)
    await hide(AREA_BASELINE, [HIDDEN, ALSO_HIDDEN])

    await submit(AREA_BASELINE, { show: HIDDEN })
    const after = await view(AREA_BASELINE)

    expect(after.columns).toEqual(
      before.columns.filter((name) => name !== ALSO_HIDDEN_HEADING)
    )
    expect(after.tags).toEqual([ALSO_HIDDEN])
    expect(after.ticked).toContain(HIDDEN)
  })

  test('Clear shows every column again', async () => {
    const before = await view(AREA_BASELINE)
    await hide(AREA_BASELINE, [HIDDEN, ALSO_HIDDEN])

    await submit(AREA_BASELINE, { clear: 'true' })
    const after = await view(AREA_BASELINE)

    expect(after.columns).toEqual(before.columns)
    expect(after.ticked).toEqual(before.choices)
    expect(after.hasHiddenSection).toBe(false)
  })

  test('shows only Ref when every column is unticked', async () => {
    const { choices } = await view(AREA_BASELINE)

    const { statusCode } = await submit(AREA_BASELINE, { apply: 'true' })
    const after = await view(AREA_BASELINE)

    expect(statusCode).toBe(statusCodes.redirect)
    expect(after.columns).toEqual(['Ref'])
    expect(after.tags).toEqual(choices)
  })

  test('accepts a single ticked column', async () => {
    await submit(AREA_BASELINE, { apply: 'true', columns: HIDDEN })

    expect((await view(AREA_BASELINE)).columns).toEqual(['Ref', HIDDEN_HEADING])
  })

  test('opens the panel on the page after a change only, and keeps the choice', async () => {
    await hide(AREA_BASELINE, [HIDDEN])

    expect((await view(AREA_BASELINE)).expanded).toBe('true')
    const later = await view(AREA_BASELINE)
    expect(later.expanded).toBe('false')
    expect(later.tags).toEqual([HIDDEN])
  })

  test('hides nothing in the same table of another project', async () => {
    await hide(AREA_BASELINE, [HIDDEN])

    expect((await view(AREA_BASELINE, OTHER_PROJECT_ID)).tags).toEqual([])
  })

  test('shows every column again after signing out', async () => {
    await hide(AREA_BASELINE, [HIDDEN])
    expect((await view(AREA_BASELINE)).tags).toEqual([HIDDEN])

    await send({ method: 'GET', url: '/auth/logout' })

    expect((await view(AREA_BASELINE)).tags).toEqual([])
  })

  test('puts the CSRF token in both of the panel’s forms', async () => {
    await hide(AREA_BASELINE, [HIDDEN])

    expect((await view(AREA_BASELINE)).crumbs).toEqual([crumb, crumb])
  })

  test.each([AREA_BASELINE, TABLES.at(-1)])(
    'rejects a change to $table without the CSRF token',
    async (target) => {
      const { statusCode } = await submit(target, {
        crumb: undefined,
        apply: 'true'
      })

      expect(statusCode).toBe(statusCodes.forbidden)
      expect((await view(target)).tags).toEqual([])
    }
  )

  test.each([AREA_BASELINE, TABLES.at(-1)])(
    'saves no change to $table for a project the user cannot open',
    async (target) => {
      vi.mocked(wreck.get).mockResolvedValueOnce({
        res: { statusCode: statusCodes.notFound },
        payload: {}
      })

      const { statusCode } = await submit(target, { clear: 'true' })

      expect(statusCode).toBe(statusCodes.notFound)
      await hide(target, [HIDDEN])
      vi.mocked(wreck.get).mockResolvedValueOnce({
        res: { statusCode: statusCodes.notFound },
        payload: {}
      })
      await submit(target, { show: HIDDEN })
      expect((await view(target)).tags).toEqual([HIDDEN])
    }
  )

  test.each([
    ['a table on another page', AREA_BASELINE, { table: 'x', clear: 'true' }],
    ['an unknown tab', TABLES.at(-1), { table: 'x', clear: 'true' }],
    ['no choice', AREA_BASELINE, {}],
    ['two choices', AREA_BASELINE, { apply: 'true', clear: 'true' }]
  ])('rejects %s', async (_name, target, payload) => {
    const { statusCode } = await submit(target, payload)

    expect(statusCode).toBe(statusCodes.badRequest)
  })

  test.each([AREA_BASELINE, TABLES.at(-1)])(
    '$table has no accessibility issues with its panel open',
    async (target) => {
      await hide(target, [HIDDEN])
      const { document } = await loadPage({
        requestUrl: pageUrl(target.page),
        server,
        auth,
        headers: { cookie: cookieHeader() }
      })

      expect(document.querySelector('.app-column-filter--open')).not.toBeNull()
      await runAxeChecks(document.documentElement)
    }
  )
})
