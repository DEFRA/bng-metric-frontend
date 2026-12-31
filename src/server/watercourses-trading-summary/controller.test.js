import { createServer } from '../server.js'
import { all, parseHtml, text } from '../test-helpers/parse-html.js'
import { statusCodes } from '../common/constants.js'
import { wreck } from '../common/helpers/wreck-client.js'
import { tileByHeading, tilesIn } from '../common/test-helpers/trading-rules.js'
import { WORKED_EXAMPLE_TRADING_RULES } from './worked-example.fixture.js'

vi.mock('../common/helpers/wreck-client.js', () => ({
  wreck: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    put: vi.fn(),
    delete: vi.fn()
  }
}))

const PROJECT_ID = '11111111-1111-4111-8111-111111111111'
const ROOT = `/projects/${PROJECT_ID}`
const PAGE_URL = `${ROOT}/watercourses-trading-summary`
// The project summary links its section heading; the other pages label it.
const WATERCOURSES_SECTION =
  'section[aria-labelledby="watercourses-heading"], section[aria-label="Watercourses"]'
const auth = {
  strategy: 'session',
  credentials: {
    sub: 'test-user',
    email: 'test@example.com',
    roles: ['aaa-bbb:bng completer:3']
  }
}

/** The statuses the backend derives for the worked example. */
const WORKED_EXAMPLE_STATUSES = {
  watercourses: { medium: 'Not met', low: 'Not met', overall: 'Not met' }
}

function projectPayload({
  tradingRules = WORKED_EXAMPLE_TRADING_RULES,
  statuses = WORKED_EXAMPLE_STATUSES,
  baseline = { watercourses: [{ id: 'baseline-ditch' }] },
  postIntervention = {
    watercourses: [{ id: 'created-ditch' }],
    tradingRules: { watercourses: tradingRules }
  }
} = {}) {
  return {
    tradingRuleStatuses: statuses,
    project: { name: 'Worked example', baseline, postIntervention }
  }
}

function withHabitats(filter) {
  const figures = structuredClone(WORKED_EXAMPLE_TRADING_RULES)
  figures.habitats = figures.habitats.filter(filter)
  return figures
}

function mockProject(payload) {
  vi.mocked(wreck.get).mockResolvedValue({
    res: { statusCode: statusCodes.ok },
    payload
  })
}

const sectionsHeaded = (root, heading) =>
  all(root, 'section').filter((section) => text(section, 'h2') === heading)

const sectionHeaded = (root, heading) => sectionsHeaded(root, heading)[0]

const tableRows = (table) =>
  all(table, 'tbody tr, tfoot tr').map((row) =>
    all(row, 'td').map((cell) => cell.textContent.trim())
  )

describe('watercourses trading summary', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  beforeEach(() => {
    mockProject(projectPayload())
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  async function renderPage() {
    const response = await server.inject({ method: 'GET', url: PAGE_URL, auth })
    expect(response.statusCode).toBe(statusCodes.ok)
    return parseHtml(response.result)
  }

  describe('left navigation', () => {
    test('shows Watercourses with Trading rules as the current page', async () => {
      const document = await renderPage()
      const nav = 'nav[aria-label="Project summary"]'
      const current = all(document, `${nav} [aria-current="page"]`)

      expect(text(document, `${nav} [aria-current="page"]`)).toBe(
        'Trading rules'
      )
      expect(current.some((element) => element.matches('strong'))).toBe(true)

      const links = Object.fromEntries(
        all(document, `${nav} a`).map((link) => [
          link.textContent,
          link.getAttribute('href')
        ])
      )
      expect(links).toMatchObject({
        Summary: `/projects/${PROJECT_ID}/project-summary`,
        'Area habitats': `/projects/${PROJECT_ID}/area-summary`,
        Watercourses: `/projects/${PROJECT_ID}/watercourses-summary`,
        Baseline: `/projects/${PROJECT_ID}/watercourses-baseline-summary`,
        'Post intervention': `/projects/${PROJECT_ID}/watercourses-post-intervention`
      })
      expect(links).not.toHaveProperty('Hedgerows')
    })

    test('links Hedgerows only when the project has a hedgerow', async () => {
      const payload = projectPayload()
      payload.project.baseline.hedgerows = [{ id: 'h1' }]
      mockProject(payload)

      const document = await renderPage()
      const hedgerows = all(
        document,
        'nav[aria-label="Project summary"] a'
      ).filter((link) => link.textContent === 'Hedgerows')

      expect(hedgerows).toHaveLength(1)
      expect(hedgerows[0].getAttribute('href')).toBe(
        `/projects/${PROJECT_ID}/hedgerows-summary`
      )
    })
  })

  describe('headings and upload button', () => {
    test('shows the project name, heading and Upload file button', async () => {
      const document = await renderPage()

      expect(text(document, 'title')).toContain('Watercourses trading summary')
      expect(text(document, '.govuk-caption-l')).toBe('Worked example')
      expect(text(document, 'h1')).toBe('Watercourses trading summary')

      const upload = all(document, 'a.govuk-button').filter(
        (link) => link.textContent.trim() === 'Upload file'
      )
      expect(upload[0].getAttribute('href')).toBe(
        `/projects/${PROJECT_ID}/upload-file?returnUrl=${encodeURIComponent(PAGE_URL)}`
      )
    })
  })

  describe('trading summary', () => {
    test('shows a status row per band present, from the backend statuses', async () => {
      const document = await renderPage()
      const table = sectionHeaded(document, 'Trading summary').querySelector(
        'table'
      )

      expect(all(table, 'th').map((th) => th.textContent)).toEqual([
        'Distinctiveness group',
        'Status'
      ])
      expect(tableRows(table)).toEqual([
        ['Medium', 'Not met'],
        ['Low', 'Not met']
      ])
      expect(all(table, '.govuk-tag--red')).toHaveLength(2)
    })

    test('omits a band that has no habitats of that distinctiveness', async () => {
      mockProject(
        projectPayload({
          tradingRules: withHabitats(
            (habitat) => habitat.distinctiveness === 'Low'
          ),
          statuses: {
            watercourses: { medium: 'Met', low: 'Not met', overall: 'Not met' }
          }
        })
      )

      const document = await renderPage()
      const table = sectionHeaded(document, 'Trading summary').querySelector(
        'table'
      )

      expect(tableRows(table)).toEqual([['Low', 'Not met']])
      expect(sectionsHeaded(document, 'Medium distinctiveness')).toHaveLength(0)
    })

    test('omits the Low row when no Low habitat is present', async () => {
      mockProject(
        projectPayload({
          tradingRules: withHabitats(
            (habitat) => habitat.distinctiveness === 'Medium'
          ),
          statuses: {
            watercourses: { medium: 'Met', low: 'Not met', overall: 'Not met' }
          }
        })
      )

      const document = await renderPage()
      const table = sectionHeaded(document, 'Trading summary').querySelector(
        'table'
      )

      expect(tableRows(table)).toEqual([['Medium', 'Met']])
      expect(text(table, '.govuk-tag--green')).toBe('Met')
      expect(sectionsHeaded(document, 'Low distinctiveness')).toHaveLength(0)
    })

    test('renders the figures without tags when no statuses were derived', async () => {
      const payload = projectPayload({ statuses: undefined })
      delete payload.tradingRuleStatuses
      mockProject(payload)

      const document = await renderPage()
      const table = sectionHeaded(document, 'Trading summary').querySelector(
        'table'
      )

      expect(tableRows(table)).toEqual([
        ['Medium', ''],
        ['Low', '']
      ])
      expect(
        all(document, '.app-watercourses-trading-summary .govuk-tag')
      ).toHaveLength(0)
      expect(text(sectionHeaded(document, 'Medium distinctiveness'), 'p')).toBe(
        '-6.18 units'
      )
    })
  })

  describe('medium distinctiveness', () => {
    test('shows the deficit tile and each medium watercourse type', async () => {
      const document = await renderPage()
      const section = sectionHeaded(document, 'Medium distinctiveness')
      const tile = '.app-unit-type-summary__tile'
      const grid = section.querySelector('table')

      expect(text(section, `${tile} h3`)).toBe(
        'Remaining losses; like for like not satisfied'
      )
      expect(text(section, `${tile} p`)).toBe('-6.18 units')
      expect(text(section, `${tile} .govuk-tag--red`)).toBe('Not met')
      expect(all(grid, 'th').map((th) => th.textContent)).toEqual([
        'Habitat type',
        'Unit change'
      ])
      expect(tableRows(grid)).toEqual([
        ['Canals', '-6.18'],
        ['Ditches', '12.92']
      ])
      expect(all(grid, 'tfoot')).toHaveLength(0)
    })

    test('shows Met when the medium band is not in deficit', async () => {
      const figures = structuredClone(WORKED_EXAMPLE_TRADING_RULES)
      figures.medium.deficit = 0
      mockProject(
        projectPayload({
          tradingRules: figures,
          statuses: {
            watercourses: { medium: 'Met', low: 'Met', overall: 'Met' }
          }
        })
      )

      const document = await renderPage()
      const medium = sectionHeaded(document, 'Medium distinctiveness')
      const tile = '.app-unit-type-summary__tile'
      const statusTable = sectionHeaded(
        document,
        'Trading summary'
      ).querySelector('table')

      expect(text(medium, `${tile} p`)).toBe('0.00 units')
      expect(text(medium, `${tile} .govuk-tag--green`)).toBe('Met')
      expect(
        tilesIn(sectionHeaded(document, 'Low distinctiveness')).map(
          ([, , tag]) => tag
        )
      ).toEqual(['', '', 'Met'])
      expect(tableRows(statusTable)).toEqual([
        ['Medium', 'Met'],
        ['Low', 'Met']
      ])
      expect(all(statusTable, '.govuk-tag--green')).toHaveLength(2)
    })

    test('does not list high or very high distinctiveness watercourses', async () => {
      const figures = structuredClone(WORKED_EXAMPLE_TRADING_RULES)
      figures.habitats.push(
        {
          habitatType: 'Other rivers and streams',
          distinctiveness: 'High',
          netUnitChange: 4
        },
        {
          habitatType: 'Priority habitat',
          distinctiveness: 'V.High',
          netUnitChange: 9
        }
      )
      mockProject(projectPayload({ tradingRules: figures }))

      const document = await renderPage()

      expect(text(document, 'body')).not.toContain('Other rivers and streams')
      expect(text(document, 'body')).not.toContain('Priority habitat')
      expect(text(document, 'body')).not.toContain('Very high')
    })
  })

  describe('low distinctiveness', () => {
    test('shows the three summary tiles and the low watercourse types', async () => {
      const document = await renderPage()
      const section = sectionHeaded(document, 'Low distinctiveness')
      const grid = section.querySelector('table')

      expect(tilesIn(section)).toEqual([
        ['Low distinctiveness net change in units', '-21.49 units', ''],
        [
          'Medium units available to offset low distinctiveness deficit',
          '12.92 units',
          ''
        ],
        ['Cumulative surplus of units', '-8.56 units', 'Not met']
      ])
      expect(all(grid, 'th').map((th) => th.textContent)).toEqual([
        'Habitat type',
        'Unit change'
      ])
      expect(tableRows(grid)).toEqual([['Culvert', '-21.49']])
      expect(all(grid, 'tfoot')).toHaveLength(0)
    })
  })

  // BMD-1263. A band is listed where the figures hold a watercourse type of
  // that band, whatever its units: the backend lists a type with a watercourse
  // in baseline or post-intervention, Complete or Incomplete, and an Incomplete
  // watercourse with no saved units comes at 0.00. Nothing here says which.
  describe('a band whose only watercourse type has 0.00 units of change', () => {
    // The band's own total, and its tiles: Medium has its remaining losses
    // tile, Low three.
    test.each([
      {
        band: 'Medium',
        type: 'Canals',
        total: ['medium', 'deficit'],
        tiles: 1
      },
      {
        band: 'Low',
        type: 'Culvert',
        total: ['low', 'netUnitChange'],
        tiles: 3
      }
    ])('still shows the $band band', async ({ band, type, total, tiles }) => {
      const figures = withHabitats(
        (habitat) =>
          habitat.distinctiveness !== band || habitat.habitatType === type
      )
      figures.habitats.find(
        (habitat) => habitat.habitatType === type
      ).netUnitChange = 0
      const [bandKey, totalKey] = total
      figures[bandKey][totalKey] = 0
      mockProject(projectPayload({ tradingRules: figures }))

      const document = await renderPage()
      const section = sectionHeaded(document, `${band} distinctiveness`)

      expect(
        tableRows(
          sectionHeaded(document, 'Trading summary').querySelector('table')
        )
      ).toEqual([
        ['Medium', 'Not met'],
        ['Low', 'Not met']
      ])
      // The band's own total is its first tile.
      const bandTiles = tilesIn(section)
      expect(bandTiles).toHaveLength(tiles)
      expect(bandTiles[0][1]).toBe('0.00 units')
      expect(tableRows(section.querySelector('table'))).toEqual([
        [type, '0.00']
      ])
    })
  })

  describe('missing data', () => {
    test('says the figures are unavailable when none were saved', async () => {
      mockProject(
        projectPayload({
          postIntervention: { watercourses: [{ id: 'created-ditch' }] },
          statuses: {
            watercourses: { medium: null, low: null, overall: null }
          }
        })
      )

      const document = await renderPage()

      expect(text(document, '.govuk-inset-text')).toContain(
        'Trading rules have not been calculated for this project'
      )
      expect(all(document, 'table')).toHaveLength(0)
    })

    test('redirects to the watercourses summary before a post-intervention upload', async () => {
      const payload = projectPayload()
      delete payload.project.postIntervention
      mockProject(payload)

      const response = await server.inject({
        method: 'GET',
        url: PAGE_URL,
        auth
      })

      expect(response.statusCode).toBe(statusCodes.redirect)
      expect(response.headers.location).toBe(
        `/projects/${PROJECT_ID}/watercourses-summary`
      )
    })

    test('redirects a project without baseline data to project summary', async () => {
      mockProject({ project: { name: 'Empty' } })

      const response = await server.inject({
        method: 'GET',
        url: PAGE_URL,
        auth
      })

      expect(response.statusCode).toBe(statusCodes.redirect)
      expect(response.headers.location).toBe(
        `/projects/${PROJECT_ID}/project-summary`
      )
    })
  })
})

describe('watercourses trading summary links', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  async function page(path, project) {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: { project }
    })
    const response = await server.inject({
      method: 'GET',
      url: `${ROOT}/${path}`,
      auth
    })
    expect(response.statusCode).toBe(statusCodes.ok)
    return parseHtml(response.result)
  }

  const baseline = {
    name: 'Riverbank restoration',
    baseline: {
      watercourses: [{ ref: 'W1', units: 1, sizeMetres: 1000 }],
      units: { watercoursesTotal: 1 }
    }
  }
  const withPi = {
    ...baseline,
    postIntervention: {
      watercourses: [
        {
          ref: 'W1',
          units: 1.2,
          sizeMetres: 1000,
          retentionCategory: 'Retained'
        }
      ],
      units: {
        watercoursesTotal: 1.2,
        watercoursesNetUnitChange: 0.2,
        watercoursesNetUnitChangePercentage: 20
      }
    }
  }

  const summaryPaths = [
    'project-summary',
    'watercourses-summary',
    'watercourses-baseline-summary',
    'watercourses-post-intervention'
  ]

  test.each(summaryPaths)(
    '%s links its watercourse results tile after PI upload',
    async (path) => {
      const document = await page(path, withPi)
      const link = all(document, '.app-unit-type-summary__tile a').filter(
        (item) => item.textContent === 'View watercourses trading rules'
      )
      expect(link).toHaveLength(1)
      expect(link[0].getAttribute('href')).toBe(PAGE_URL)
    }
  )

  test.each(summaryPaths.slice(0, 3))(
    '%s has no trading link before PI upload',
    async (path) => {
      const document = await page(path, baseline)
      expect(all(document, `a[href="${PAGE_URL}"]`)).toHaveLength(0)
    }
  )

  test.each(summaryPaths.slice(1))(
    '%s links trading rules in the left navigation after PI upload',
    async (path) => {
      const document = await page(path, withPi)
      const link = all(document, 'nav[aria-label="Project summary"] a').filter(
        (item) => item.textContent === 'Trading rules'
      )
      expect(link).toHaveLength(1)
      expect(link[0].getAttribute('href')).toBe(PAGE_URL)
    }
  )

  test.each(summaryPaths.slice(1, 3))(
    '%s has only Baseline under Watercourses before PI upload',
    async (path) => {
      const document = await page(path, baseline)
      const children =
        'nav[aria-label="Project summary"] .app-project-navigation__child'
      expect(all(document, children)).toHaveLength(1)
      expect(text(document, children).trim()).toBe('Baseline')
    }
  )

  // BMD-1247: figures that list nothing the trading summary shows.
  describe.each([
    ['no watercourse habitat types', []],
    [
      'only a very low distinctiveness habitat type',
      [{ habitatType: 'Ditches', distinctiveness: 'V.Low', netUnitChange: 0 }]
    ]
  ])('with figures listing %s', (_, habitats) => {
    const project = {
      ...withPi,
      postIntervention: {
        ...withPi.postIntervention,
        tradingRules: { watercourses: { habitats } }
      }
    }

    test.each(summaryPaths)(
      '%s keeps the verdict, with no link',
      async (path) => {
        // The verdict still shows, as the downloaded report shows it.
        vi.mocked(wreck.get).mockResolvedValue({
          res: { statusCode: statusCodes.ok },
          payload: {
            project,
            tradingRuleStatuses: { watercourses: { overall: 'Met' } }
          }
        })
        const response = await server.inject({
          method: 'GET',
          url: `${ROOT}/${path}`,
          auth
        })
        expect(response.statusCode).toBe(statusCodes.ok)
        const document = parseHtml(response.result)
        const tile = tileByHeading(
          document.querySelector(WATERCOURSES_SECTION),
          'Trading Rules'
        )

        expect(tile.textContent).toContain('View trading rules')
        expect(tile.textContent).not.toContain('Not applicable')
        expect(all(tile, 'a')).toHaveLength(0)
        expect(text(tile, '.govuk-tag').trim()).toBe('Met')
        expect(all(document, `a[href="${PAGE_URL}"]`)).toHaveLength(0)
      }
    )

    test('the trading summary route redirects to the watercourses summary', async () => {
      vi.mocked(wreck.get).mockResolvedValue({
        res: { statusCode: statusCodes.ok },
        payload: { project }
      })
      const response = await server.inject({
        method: 'GET',
        url: PAGE_URL,
        auth
      })

      expect(response.statusCode).toBe(statusCodes.redirect)
      expect(response.headers.location).toBe(`${ROOT}/watercourses-summary`)
    })
  })

  test('the trading summary route marks Trading rules current', async () => {
    const document = await page('watercourses-trading-summary', withPi)
    expect(text(document, 'h1')).toBe('Watercourses trading summary')
    expect(
      text(document, 'nav[aria-label="Project summary"] [aria-current="page"]')
    ).toBe('Trading rules')
  })
})
