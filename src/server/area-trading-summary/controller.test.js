import { createServer } from '../server.js'
import { all, parseHtml, text } from '../test-helpers/parse-html.js'
import { statusCodes } from '../common/constants.js'
import { wreck } from '../common/helpers/wreck-client.js'
import { tilesIn } from '../common/test-helpers/trading-rules.js'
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
const PAGE_URL = `/projects/${PROJECT_ID}/area-trading-summary`
const NAVIGATION = 'nav[aria-label="Project summary"]'
const TILE = '.app-unit-type-summary__tile'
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
  areaHabitats: { medium: 'Not met', low: 'Met', overall: 'Not met' }
}

function projectPayload({
  tradingRules = WORKED_EXAMPLE_TRADING_RULES,
  statuses = WORKED_EXAMPLE_STATUSES,
  baseline = { units: { habitatsTotal: 160 } },
  postIntervention = {
    units: { habitatsTotal: 170 },
    tradingRules: { areaHabitats: tradingRules }
  }
} = {}) {
  return {
    tradingRuleStatuses: statuses,
    project: { name: 'Worked example', baseline, postIntervention }
  }
}

function withHabitatTypes(filter) {
  const figures = structuredClone(WORKED_EXAMPLE_TRADING_RULES)
  figures.habitatTypes = figures.habitatTypes.filter(filter)
  return figures
}

function mockProject(payload) {
  vi.mocked(wreck.get).mockResolvedValue({
    res: { statusCode: statusCodes.ok },
    payload
  })
}

/** The section whose heading is exactly this text. */
const sectionHeaded = (document, heading) =>
  all(document, 'section').filter((section) => text(section, 'h2') === heading)

/** The cells of every body and footer row under `root`, row by row. */
const tableRows = (root) =>
  all(root, 'tbody tr, tfoot tr').map((row) =>
    all(row, 'td').map((cell) => cell.textContent.trim())
  )

const headersIn = (root) => all(root, 'th').map((th) => th.textContent)

/** The grid that follows the subheading with this text, as a list of 0 or 1. */
const gridUnder = (document, heading) => {
  const subheading = all(document, 'h3').find(
    (h3) => h3.textContent === heading
  )
  let sibling = subheading?.nextElementSibling
  while (sibling && !sibling.matches('table')) {
    sibling = sibling.nextElementSibling
  }
  return sibling ? [sibling] : []
}

describe('area trading summary', () => {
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

  describe('AC1 left navigation', () => {
    test('shows the area section with Trading as the current page', async () => {
      const document = await renderPage()
      const current = all(document, `${NAVIGATION} [aria-current="page"]`)

      expect(current.map((element) => element.textContent).join('')).toBe(
        'Trading rules'
      )
      expect(current.some((element) => element.matches('strong'))).toBe(true)

      const links = Object.fromEntries(
        all(document, `${NAVIGATION} a`).map((link) => [
          link.textContent,
          link.getAttribute('href')
        ])
      )
      // The area Post-intervention link arrives with the area post-intervention
      // page itself, which is a separate story.
      expect(links).toMatchObject({
        Summary: `/projects/${PROJECT_ID}/project-summary`,
        'Area habitats': `/projects/${PROJECT_ID}/area-summary`,
        Baseline: `/projects/${PROJECT_ID}/area-baseline`
      })
      expect(links).not.toHaveProperty('Hedgerows')
      expect(links).not.toHaveProperty('Watercourses')
    })

    test('links Hedgerows and Watercourses only when the project has them', async () => {
      const payload = projectPayload()
      payload.project.baseline.hedgerows = [{ id: 'h1' }]
      payload.project.postIntervention.watercourses = [{ id: 'w1' }]
      mockProject(payload)

      const document = await renderPage()
      const links = all(document, `${NAVIGATION} a`)

      expect(
        links.filter((link) => link.textContent === 'Hedgerows')
      ).toHaveLength(1)
      expect(
        links
          .filter((link) => link.textContent === 'Watercourses')[0]
          .getAttribute('href')
      ).toBe(`/projects/${PROJECT_ID}/watercourses-summary`)
    })
  })

  describe('AC2 headings and upload button', () => {
    test('shows the project name, heading and Upload file button', async () => {
      const document = await renderPage()

      expect(text(document, 'title')).toContain('Area habitats trading summary')
      expect(text(document, '.govuk-caption-l')).toBe('Worked example')
      expect(text(document, 'h1')).toBe('Area habitats trading summary')

      const upload = all(document, 'a.govuk-button').filter(
        (link) => link.textContent.trim() === 'Upload file'
      )
      expect(upload[0].getAttribute('href')).toBe(
        `/projects/${PROJECT_ID}/upload-file?returnUrl=${encodeURIComponent(PAGE_URL)}`
      )
    })
  })

  describe('AC3 trading summary', () => {
    test('shows a status row per band present, from the backend statuses', async () => {
      const document = await renderPage()
      const [section] = sectionHeaded(document, 'Trading summary')

      expect(headersIn(section)).toEqual(['Distinctiveness group', 'Status'])
      expect(tableRows(section)).toEqual([
        ['Medium', 'Not met'],
        ['Low', 'Met']
      ])
      expect(text(section, 'table .govuk-tag--red')).toBe('Not met')
      expect(text(section, 'table .govuk-tag--green')).toBe('Met')
    })

    test('omits the Medium row when no Medium habitat is present', async () => {
      mockProject(
        projectPayload({
          tradingRules: withHabitatTypes((h) => h.distinctiveness === 'Low'),
          statuses: {
            areaHabitats: { medium: 'Met', low: 'Not met', overall: 'Not met' }
          }
        })
      )

      const document = await renderPage()
      const [summary] = sectionHeaded(document, 'Trading summary')

      expect(tableRows(summary)).toEqual([['Low', 'Not met']])
      expect(sectionHeaded(document, 'Medium distinctiveness')).toHaveLength(0)
      // BMD-1263 AC3: no broad habitat grid, the merged intertidal one included.
      expect(gridUnder(document, 'Grassland')).toHaveLength(0)
      expect(text(document, 'body')).not.toContain(
        'Intertidal sediment and Intertidal hard structures'
      )

      const [lowSection] = sectionHeaded(document, 'Low distinctiveness')
      expect(tilesIn(lowSection).map(([, , tag]) => tag)).toEqual([
        '',
        '',
        'Not met'
      ])
      expect(text(lowSection, '.govuk-tag--red')).toBe('Not met')
    })

    test('omits the Low row when no Low habitat is present', async () => {
      mockProject(
        projectPayload({
          tradingRules: withHabitatTypes((h) => h.distinctiveness === 'Medium')
        })
      )

      const document = await renderPage()
      const [summary] = sectionHeaded(document, 'Trading summary')

      expect(tableRows(summary)).toEqual([['Medium', 'Not met']])
      expect(sectionHeaded(document, 'Low distinctiveness')).toHaveLength(0)
    })
  })

  describe('AC4 medium distinctiveness tile', () => {
    test('shows the Medium deficit to 2 dp with its status', async () => {
      const document = await renderPage()
      const [section] = sectionHeaded(document, 'Medium distinctiveness')

      expect(text(section, `${TILE} h3`)).toBe(
        'Medium distinctiveness unit deficit required to meet trading rules'
      )
      expect(text(section, `${TILE} p`)).toBe('-9.42 units')
      expect(text(section, `${TILE} .govuk-tag--red`)).toBe('Not met')
    })

    test('shows Met when no Medium broad habitat is in deficit', async () => {
      const figures = structuredClone(WORKED_EXAMPLE_TRADING_RULES)
      figures.medium.deficit = 0
      mockProject(
        projectPayload({
          tradingRules: figures,
          statuses: {
            areaHabitats: { medium: 'Met', low: 'Met', overall: 'Met' }
          }
        })
      )

      const document = await renderPage()
      const [section] = sectionHeaded(document, 'Medium distinctiveness')

      expect(text(section, `${TILE} p`)).toBe('0.00 units')
      expect(text(section, `${TILE} .govuk-tag--green`)).toBe('Met')
    })
  })

  describe('AC5 medium distinctiveness unit change', () => {
    test('shows a grid per non-intertidal broad habitat, ordered as saved', async () => {
      const document = await renderPage()
      const [section] = sectionHeaded(document, 'Medium distinctiveness')

      expect(
        all(section, 'h3.govuk-heading-m').map((h3) => h3.textContent)
      ).toEqual([
        'Grassland',
        'Heathland and shrub',
        'Lakes',
        'Woodland and forest',
        'Intertidal sediment and Intertidal hard structures'
      ])
    })

    test.each([
      [
        'Grassland',
        [
          ['Other lowland acid grassland', '108.29'],
          ['Other neutral grassland', '6.19'],
          ['Upland acid grassland', '5.09'],
          ['Total broad habitat change', '119.57']
        ]
      ],
      [
        'Heathland and shrub',
        [
          ['Blackthorn scrub', '0.18'],
          ['Gorse scrub', '-2.00'],
          ['Mixed scrub', '0.00'],
          ['Willow scrub', '0.40'],
          ['Total broad habitat change', '-1.42']
        ]
      ],
      [
        'Lakes',
        [
          ['Reservoirs', '2.95'],
          ['Total broad habitat change', '2.95']
        ]
      ],
      [
        'Woodland and forest',
        [
          ["Other Scot's pine woodland", '0.00'],
          ['Total broad habitat change', '0.00']
        ]
      ]
    ])('shows the worked example figures for %s', async (heading, rows) => {
      const document = await renderPage()
      const [grid] = gridUnder(document, heading)

      expect(headersIn(grid)).toEqual(['Habitat type', 'Unit change'])
      expect(tableRows(grid)).toEqual(rows)
    })

    test('merges the two intertidal broad habitats into one grid', async () => {
      const document = await renderPage()
      const [grid] = gridUnder(
        document,
        'Intertidal sediment and Intertidal hard structures'
      )

      expect(headersIn(grid)).toEqual([
        'Broad habitat',
        'Habitat type',
        'On-site unit change'
      ])
      expect(tableRows(grid)).toEqual([
        [
          'Intertidal hard structures',
          'Artificial hard structures with integrated greening of grey infrastructure (IGGI)',
          '-4.00'
        ],
        ['Intertidal sediment', 'Littoral coarse sediment', '-4.00'],
        ['Intertidal sediment', 'Littoral sand', '0.00'],
        ['Total broad habitat change', '', '-8.00']
      ])
    })

    test('shows no intertidal grid when no Medium intertidal habitat is present', async () => {
      const figures = withHabitatTypes(
        (h) => !h.broadHabitat.startsWith('Intertidal')
      )
      figures.medium.broadHabitats = figures.medium.broadHabitats.filter(
        (b) => !b.broadHabitat.startsWith('Intertidal')
      )
      mockProject(projectPayload({ tradingRules: figures }))

      const document = await renderPage()

      expect(text(document, 'body')).not.toContain(
        'Intertidal sediment and Intertidal hard structures'
      )
      expect(gridUnder(document, 'Grassland')).toHaveLength(1)
    })
  })

  describe('AC6 and AC7 low distinctiveness', () => {
    test('shows the three Low summary tiles to 2 dp', async () => {
      const document = await renderPage()
      expect(
        tilesIn(sectionHeaded(document, 'Low distinctiveness')[0])
      ).toEqual([
        ['Low distinctiveness net change in units', '-90.00 units', ''],
        [
          'Medium units available to offset low distinctiveness deficit',
          '122.52 units',
          ''
        ],
        ['Cumulative surplus of units', '32.52 units', 'Met']
      ])
    })

    test('lists every Low habitat with the band total', async () => {
      const document = await renderPage()
      const [section] = sectionHeaded(document, 'Low distinctiveness')

      expect(headersIn(section)).toEqual([
        'Broad habitat',
        'Habitat type',
        'On-site unit change'
      ])
      expect(tableRows(section)).toEqual([
        ['Urban', 'Allotments', '-30.00'],
        ['Urban', 'Bioswale', '-60.00'],
        ['Total on-site unit change', '', '-90.00']
      ])
    })
  })

  // BMD-1263. A band is listed where the figures hold a habitat type of that
  // band, whatever its units: the backend lists a type with a habitat in
  // baseline or post-intervention, Complete or Incomplete, and an Incomplete
  // habitat with no saved units comes at 0.00. Nothing here says which.
  describe('a band whose only habitat type has 0.00 units of change', () => {
    const ALL_STATUS_ROWS = [
      ['Medium', 'Not met'],
      ['Low', 'Met']
    ]

    test('still shows the Medium band, with its broad habitat grid', async () => {
      const figures = withHabitatTypes(
        (h) =>
          h.distinctiveness !== 'Medium' ||
          h.habitatType === 'Heathland and shrub - Mixed scrub'
      )
      figures.medium.broadHabitats = [
        { broadHabitat: 'Heathland and shrub', netUnitChange: 0 }
      ]
      figures.medium.deficit = 0
      mockProject(projectPayload({ tradingRules: figures }))

      const document = await renderPage()
      const [section] = sectionHeaded(document, 'Medium distinctiveness')

      expect(tableRows(sectionHeaded(document, 'Trading summary')[0])).toEqual(
        ALL_STATUS_ROWS
      )
      const tiles = tilesIn(section)
      expect(tiles).toHaveLength(1)
      expect(tiles[0][1]).toBe('0.00 units')
      expect(all(section, 'table')).toHaveLength(1)
      expect(tableRows(gridUnder(document, 'Heathland and shrub')[0])).toEqual([
        ['Mixed scrub', '0.00'],
        ['Total broad habitat change', '0.00']
      ])
    })

    test('still shows the Low band, with its tiles and grid', async () => {
      const figures = withHabitatTypes(
        (h) =>
          h.distinctiveness !== 'Low' || h.habitatType === 'Urban - Allotments'
      )
      figures.habitatTypes.find(
        (h) => h.habitatType === 'Urban - Allotments'
      ).netUnitChange = 0
      figures.low.netUnitChange = 0
      mockProject(projectPayload({ tradingRules: figures }))

      const document = await renderPage()
      const [section] = sectionHeaded(document, 'Low distinctiveness')

      expect(tableRows(sectionHeaded(document, 'Trading summary')[0])).toEqual(
        ALL_STATUS_ROWS
      )
      expect(all(section, TILE)).toHaveLength(3)
      expect(tableRows(section)).toEqual([
        ['Urban', 'Allotments', '0.00'],
        ['Total on-site unit change', '', '0.00']
      ])
    })
  })

  describe('missing data', () => {
    test('says the figures are unavailable when none were saved', async () => {
      mockProject(
        projectPayload({
          postIntervention: { units: { habitatsTotal: 1 } },
          statuses: {
            areaHabitats: { medium: null, low: null, overall: null }
          }
        })
      )

      const document = await renderPage()

      expect(text(document, '.govuk-inset-text')).toContain(
        'Trading rules have not been calculated for this project'
      )
      expect(all(document, 'table')).toHaveLength(0)
    })

    test('redirects to the area summary before a post-intervention upload', async () => {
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
        `/projects/${PROJECT_ID}/area-summary`
      )
    })

    // BMD-1247: the service says "Not applicable" rather than linking here.
    test.each([
      ['no habitat types', []],
      [
        'only high distinctiveness habitat types',
        [
          {
            habitatType: 'Grassland - Lowland meadows',
            distinctiveness: 'High',
            netUnitChange: 0
          }
        ]
      ]
    ])(
      'redirects to the area summary when the figures list %s',
      async (_, habitatTypes) => {
        mockProject(
          projectPayload({
            tradingRules: { ...WORKED_EXAMPLE_TRADING_RULES, habitatTypes }
          })
        )

        const response = await server.inject({
          method: 'GET',
          url: PAGE_URL,
          auth
        })

        expect(response.statusCode).toBe(statusCodes.redirect)
        expect(response.headers.location).toBe(
          `/projects/${PROJECT_ID}/area-summary`
        )
      }
    )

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
