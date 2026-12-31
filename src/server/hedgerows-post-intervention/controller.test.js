import { createServer } from '../server.js'
import { all, cellUnder, parseHtml, text } from '../test-helpers/parse-html.js'
import { statusCodes } from '../common/constants.js'
import { wreck } from '../common/helpers/wreck-client.js'
import {
  tradingSummaryFigures,
  tileByHeading,
  tilesByHeading,
  withTradingRuleStatus
} from '../common/test-helpers/trading-rules.js'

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
const PAGE_PATH = `/projects/${PROJECT_ID}/hedgerows-post-intervention`
const auth = {
  strategy: 'session',
  credentials: {
    sub: 'test-user',
    email: 'test@example.com',
    roles: ['aaa-bbb:bng completer:3']
  }
}

const retainedHedgerow = {
  featureId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  ref: 'P-A2',
  units: 0.5,
  sizeMetres: 1000,
  retentionCategory: 'Retained',
  proposed: {
    type: 'Native hedgerow',
    distinctiveness: 'Medium',
    distinctivenessScore: 4,
    condition: 'Fairly Poor',
    conditionScore: 1
  }
}

const enhancedHedgerow = {
  featureId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  ref: 'P-A3',
  units: 0.4,
  sizeMetres: 800,
  retentionCategory: 'Enhanced',
  proposed: {
    type: 'Species-rich native hedgerow',
    distinctiveness: 'High',
    distinctivenessScore: 6,
    condition: 'Good',
    conditionScore: 3,
    standardTimeToTargetCondition: '10',
    advanceYears: 1,
    delayYears: 0,
    finalTimeToTargetCondition: '9 years (0.7)',
    difficulty: 'Low',
    difficultyMultiplier: 1,
    standardDifficulty: 'Medium'
  }
}

const createdHedgerowFirst = {
  featureId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  ref: 'P-A1',
  units: 0.74,
  sizeMetres: 500,
  retentionCategory: 'Created',
  proposed: {
    type: 'Native hedgerow - associated with bank or ditch',
    distinctiveness: 'Low',
    distinctivenessScore: 2,
    condition: 'Moderate',
    conditionScore: 2,
    standardTimeToTargetCondition: '1',
    advanceYears: 10,
    delayYears: 2,
    finalTimeToTargetCondition: '10 years (0.5555)',
    difficulty: 'Medium',
    difficultyMultiplier: 0.67,
    standardDifficulty: 'Medium'
  }
}

const createdHedgerowSecond = {
  featureId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
  ref: 'P-A10',
  units: 0.01,
  sizeMetres: 100,
  retentionCategory: 'Created',
  proposed: {
    type: 'Line of trees',
    distinctiveness: 'Low',
    distinctivenessScore: 2,
    condition: 'Poor',
    conditionScore: 1,
    standardTimeToTargetCondition: '5',
    advanceYears: 0,
    delayYears: 0,
    finalTimeToTargetCondition: '5 years (1)',
    difficulty: 'Low',
    difficultyMultiplier: 1,
    standardDifficulty: 'Low'
  }
}

const populatedProject = {
  project: {
    name: 'Riverbank restoration',
    baseline: {
      hedgerows: [{}],
      units: { hedgerowsTotal: 1.52 }
    },
    postIntervention: {
      ...tradingSummaryFigures('hedgerows'),
      hedgerows: [
        retainedHedgerow,
        enhancedHedgerow,
        createdHedgerowSecond,
        createdHedgerowFirst
      ],
      watercourses: [{}],
      units: {
        hedgerowsTotal: 1.64,
        hedgerowsNetUnitChange: 0.12,
        hedgerowsNetUnitChangePercentage: 7.72
      }
    }
  }
}

describe('hedgerows post intervention', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  beforeEach(() => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: populatedProject
    })
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  test('renders the page heading, project name and results subheading', async () => {
    const { result, statusCode } = await server.inject({
      method: 'GET',
      url: PAGE_PATH,
      auth
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('Riverbank restoration')
    expect(result).toContain(
      '<h1 class="govuk-heading-xl govuk-!-margin-bottom-0">Post intervention for hedgerows</h1>'
    )
    expect(result).toContain(
      '<h2 class="govuk-heading-m">Hedgerows results</h2>'
    )
    expect(result).toContain(
      '<h2 class="govuk-heading-m">Hedgerow habitat details</h2>'
    )
  })

  test('renders the upload action with a return URL back to this page', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: PAGE_PATH,
      auth
    })
    const href =
      `/projects/${PROJECT_ID}/upload-file?` +
      `returnUrl=%2Fprojects%2F${PROJECT_ID}%2Fhedgerows-post-intervention`

    expect(result).toContain(`href="${href}"`)
  })

  test('renders results tiles with a baseline link and no post-intervention self-link', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: PAGE_PATH,
      auth
    })

    const document = parseHtml(result)
    const summary = all(document, '.app-unit-type-summary')
    const summaryText = text(document, '.app-unit-type-summary')
    const baselineLink = all(document, '.app-unit-type-summary a').filter(
      (link) => link.textContent.trim() === 'View on-site hedgerows baseline'
    )
    const postInterventionTile = all(
      document,
      '.app-unit-type-summary .app-unit-type-summary__secondary .app-unit-type-summary__tile'
    )[1]

    expect(summary).toHaveLength(1)
    expect(summaryText).toContain('7.72%')
    expect(summaryText).toContain('1.52 units')
    expect(summaryText).toContain('1.64 units')
    expect(summaryText).toContain('0.12 units')
    expect(baselineLink).toHaveLength(1)
    expect(baselineLink[0].getAttribute('href')).toBe(
      `/projects/${PROJECT_ID}/hedgerows-baseline`
    )
    expect(postInterventionTile.textContent).not.toContain(
      'View on-site hedgerows post intervention'
    )
    expect(all(postInterventionTile, 'a')).toHaveLength(0)
  })

  test('marks Post-intervention as current and links the rest of the left nav', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: PAGE_PATH,
      auth
    })

    const document = parseHtml(result)
    const navigation = 'nav[aria-label="Project summary"]'
    const navLinks = all(document, `${navigation} a`)

    expect(text(document, `${navigation} [aria-current="page"]`)).toBe(
      'Post intervention'
    )
    expect(
      navLinks
        .find((link) => link.textContent === 'Summary')
        .getAttribute('href')
    ).toBe(`/projects/${PROJECT_ID}/project-summary`)
    expect(
      navLinks
        .find((link) => link.textContent === 'Area habitats')
        .getAttribute('href')
    ).toBe(`/projects/${PROJECT_ID}/area-summary`)
    expect(
      navLinks
        .find((link) => link.textContent === 'Hedgerows')
        .getAttribute('href')
    ).toBe(`/projects/${PROJECT_ID}/hedgerows-summary`)
    expect(
      navLinks
        .find((link) => link.textContent === 'Baseline')
        .getAttribute('href')
    ).toBe(`/projects/${PROJECT_ID}/hedgerows-baseline`)
    expect(
      navLinks
        .find((link) => link.textContent === 'Watercourses')
        .getAttribute('href')
    ).toBe(`/projects/${PROJECT_ID}/watercourses-summary`)
  })

  test('uses post-intervention-only summary behaviour when no baseline hedgerows exist', async () => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: {
        project: {
          name: 'Created only',
          baseline: { units: { hedgerowsTotal: 0 } },
          postIntervention: {
            hedgerows: [{ retentionCategory: 'Created' }],
            units: { hedgerowsTotal: 1.99 }
          }
        }
      }
    })

    const { result } = await server.inject({
      method: 'GET',
      url: PAGE_PATH,
      auth
    })

    const document = parseHtml(result)
    const navigation = 'nav[aria-label="Project summary"]'
    const hedgerowsSummary = text(document, '.app-unit-type-summary')

    expect(text(document, `${navigation} [aria-current="page"]`)).toBe(
      'Post intervention'
    )
    expect(
      all(document, `${navigation} a`).filter(
        (link) => link.textContent === 'Baseline'
      )
    ).toHaveLength(0)
    expect(text(document, navigation)).not.toContain('Watercourses')
    expect(hedgerowsSummary).toContain('Not applicable')
    expect(all(document, '.app-unit-type-summary .govuk-tag')).toHaveLength(0)
    expect(hedgerowsSummary).not.toContain('View on-site baseline')
    expect(hedgerowsSummary).not.toContain(
      'Upload on-site post intervention file'
    )
  })

  test('shows Retained, Enhanced and Created GOV.UK tabs with in-page hash links', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: PAGE_PATH,
      auth
    })

    const document = parseHtml(result)
    const tabLinks = all(document, '.govuk-tabs a')
    const labels = all(document, '.govuk-tabs .govuk-tabs__tab').map((link) =>
      link.textContent.trim()
    )
    const selectedTab = all(
      document,
      '.govuk-tabs__list-item--selected .govuk-tabs__tab'
    )

    expect(labels).toEqual(['Retained', 'Enhanced', 'Created'])
    expect(all(document, 'main h2.govuk-heading-m')[1].textContent.trim()).toBe(
      'Hedgerow habitat details'
    )
    expect(text(document, '.govuk-tabs .govuk-tabs__title').trim()).toBe(
      'Intervention type'
    )
    expect(selectedTab[0].tagName).toBe('A')
    expect(
      tabLinks.filter((link) => link.textContent.trim() === 'Retained')
    ).toHaveLength(1)
    expect(
      tabLinks
        .find((link) => link.textContent.trim() === 'Enhanced')
        .getAttribute('href')
    ).toBe('#enhanced')
    expect(
      tabLinks
        .find((link) => link.textContent.trim() === 'Created')
        .getAttribute('href')
    ).toBe('#created')
    expect(text(document, '#retained h3')).toBe('Retained hedgerow habitats')
    expect(text(document, '#enhanced h3')).toBe('Enhanced hedgerow habitats')
    expect(text(document, '#created h3')).toBe('Created hedgerow habitats')
  })

  test('renders every tab panel on a single page load', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: PAGE_PATH,
      auth
    })

    const document = parseHtml(result)

    expect(all(document, '#retained')).toHaveLength(1)
    expect(all(document, '#enhanced')).toHaveLength(1)
    expect(all(document, '#created')).toHaveLength(1)
    expect(
      all(document, '.govuk-tabs__tab').map((a) => a.textContent.trim())
    ).toEqual(['Retained', 'Enhanced', 'Created'])
  })

  test('shows the retained grid subheading, columns, totals and unsorted headers', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: PAGE_PATH,
      auth
    })

    const document = parseHtml(result)
    const panel = document.querySelector('#retained')
    const headers = all(panel, 'thead th').map((heading) => heading.textContent)
    const refs = all(panel, 'tbody a').map((link) => link.textContent)

    expect(text(panel, 'h3')).toBe('Retained hedgerow habitats')
    expect(headers).toEqual([
      'Ref',
      'Status',
      'Units',
      'Size',
      'Habitat type',
      'Distinctiveness',
      'Condition',
      'Strategic significance'
    ])
    expect(headers).not.toContain('Target condition')
    expect(all(panel, 'th[aria-sort="none"]')).toHaveLength(headers.length)
    expect(refs).toEqual(['P-A2'])
    expect(panel.querySelector('tbody a').getAttribute('href')).toBe(
      `/post-intervention-habitat-details?featureId=${retainedHedgerow.featureId}&projectId=${PROJECT_ID}&returnUrl=${encodeURIComponent(PAGE_PATH)}`
    )
    expect(text(panel, 'tbody')).toContain('0.50')
    expect(text(panel, 'tbody')).toContain('1km')
    expect(text(panel, 'tbody')).toContain('Fairly Poor (1)')
    expect(text(panel, 'tfoot')).toContain('Total')
    expect(text(panel, 'tfoot')).toContain('0.50')
    expect(text(panel, 'tfoot')).toContain('1km')
    expect(
      panel.querySelector('.moj-scrollable-pane').getAttribute('aria-label')
    ).toBe('Retained hedgerow habitats')
  })

  test('shows enhanced columns without condition in the Enhanced panel', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: PAGE_PATH,
      auth
    })

    const document = parseHtml(result)
    const panel = document.querySelector('#enhanced')
    const headers = all(panel, 'thead th').map((heading) => heading.textContent)
    const row = text(panel, 'tbody')

    expect(text(panel, 'h3')).toBe('Enhanced hedgerow habitats')
    expect(headers).toContain('Target condition')
    expect(headers).toContain('Standard time to target')
    expect(headers).toContain('Advance')
    expect(headers).toContain('Delay')
    expect(headers).toContain('Final time to target')
    expect(headers).toContain('Standard difficulty')
    expect(headers).toContain('Applied difficulty')
    expect(headers).not.toContain('Condition')
    expect(row).toContain('Good (3)')
    expect(row).toContain('10 years')
    expect(row).toContain('1 year')
    expect(row).toContain('0 years')
    expect(row).toContain('9 years (0.700)')
    // The standard band, not the applied Low (1) the advance earns.
    expect(cellUnder(panel, 'Standard difficulty')).toBe('Medium')
    expect(cellUnder(panel, 'Applied difficulty')).toBe('Low (1)')
  })

  test('sorts created habitats by ref and totals their units and size', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: PAGE_PATH,
      auth
    })

    const document = parseHtml(result)
    const panel = document.querySelector('#created')
    const refs = all(panel, 'tbody a').map((link) => link.textContent)
    const footer = text(panel, 'tfoot')

    expect(text(panel, 'h3')).toBe('Created hedgerow habitats')
    expect(refs).toEqual(['P-A1', 'P-A10'])
    expect(footer).toContain('0.75')
    expect(footer).toContain('0.6km')
  })

  test('shows an incomplete Created or Enhanced hedgerow as 0.00 units (BMD-1046 AC2), leaving a Retained row blank', async () => {
    const project = structuredClone(populatedProject)
    const created = project.project.postIntervention.hedgerows.find(
      (h) => h.ref === 'P-A1'
    )
    Object.assign(created, { units: null, status: 'Incomplete' })
    const enhanced = project.project.postIntervention.hedgerows.find(
      (h) => h.ref === 'P-A3'
    )
    Object.assign(enhanced, { units: null, status: 'Incomplete' })
    const retained = project.project.postIntervention.hedgerows.find((h) =>
      String(h.retentionCategory).includes('Retained')
    )
    Object.assign(retained, { units: null })
    const snapshot = structuredClone(project)
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: project
    })

    const { result } = await server.inject({
      method: 'GET',
      url: PAGE_PATH,
      auth
    })

    const document = parseHtml(result)
    const unitsCell = (panelId, ref) => {
      const panel = document.querySelector(panelId)
      const columns = all(panel, 'thead th').map((el) => el.textContent.trim())
      const cells = all(panel, 'tbody tr')
        .filter((tr) => tr.querySelector('a')?.textContent === ref)
        .flatMap((tr) => all(tr, 'td'))
      return cells[columns.indexOf('Units')]
    }
    expect(unitsCell('#created', 'P-A1').textContent.trim()).toBe('0.00')
    expect(unitsCell('#created', 'P-A1').getAttribute('data-sort-value')).toBe(
      '0'
    )
    expect(unitsCell('#enhanced', enhanced.ref).textContent.trim()).toBe('0.00')
    expect(
      unitsCell('#enhanced', enhanced.ref).getAttribute('data-sort-value')
    ).toBe('0')
    expect(unitsCell('#retained', retained.ref).textContent.trim()).toBe('')
    expect(project).toEqual(snapshot)
  })

  test('hides tabs that have no matching habitats', async () => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: {
        project: {
          name: 'Created only',
          baseline: { hedgerows: [{}], units: { hedgerowsTotal: 1 } },
          postIntervention: {
            hedgerows: [{ retentionCategory: 'Created' }],
            units: { hedgerowsTotal: 1 }
          }
        }
      }
    })

    const { result } = await server.inject({
      method: 'GET',
      url: PAGE_PATH,
      auth
    })

    const document = parseHtml(result)

    expect(text(document, '.govuk-tabs .govuk-tabs__tab').trim()).toBe(
      'Created'
    )
    expect(all(document, '.govuk-tabs a.govuk-tabs__tab')).toHaveLength(1)
    expect(text(document, '.govuk-tabs')).not.toContain('Retained')
    expect(text(document, '.govuk-tabs')).not.toContain('Enhanced')
    expect(all(document, '#created')).toHaveLength(1)
    expect(all(document, '#retained')).toHaveLength(0)
    expect(all(document, '#enhanced')).toHaveLength(0)
  })

  test('redirects a project without baseline data to project summary', async () => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: { project: { name: 'No baseline' } }
    })

    const { statusCode, headers } = await server.inject({
      method: 'GET',
      url: PAGE_PATH,
      auth
    })

    expect(statusCode).toBe(statusCodes.redirect)
    expect(headers.location).toBe(`/projects/${PROJECT_ID}/project-summary`)
  })

  test('rejects an invalid project id', async () => {
    const { statusCode } = await server.inject({
      method: 'GET',
      url: '/projects/not-a-uuid/hedgerows-post-intervention',
      auth
    })

    expect(statusCode).toBe(statusCodes.badRequest)
    expect(wreck.get).not.toHaveBeenCalled()
  })

  test('requires authentication', async () => {
    const { statusCode, headers } = await server.inject({
      method: 'GET',
      url: PAGE_PATH
    })

    expect(statusCode).toBe(statusCodes.redirect)
    expect(headers.location).toBe('/auth/forbidden')
  })
})

describe('hedgerows post intervention trading rules status', () => {
  let server

  const projectWithStatus = (overall) =>
    withTradingRuleStatus(populatedProject, 'hedgerows', overall)

  const renderWith = async (payload) => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload
    })
    const { result } = await server.inject({
      method: 'GET',
      url: PAGE_PATH,
      auth
    })
    return parseHtml(result)
  }

  const tradingRulesTile = (document) =>
    tileByHeading(document, 'Trading Rules')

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

  test('shows Met in the trading rules tile', async () => {
    const document = await renderWith(projectWithStatus('Met'))
    const tile = tradingRulesTile(document)

    expect(text(tile, '.govuk-tag')).toBe('Met')
    expect(
      tile.querySelector('.govuk-tag').classList.contains('govuk-tag--green')
    ).toBe(true)
  })

  test('shows Not met in the trading rules tile', async () => {
    // The site-wide verdict, not a band: here Low fails while Medium and Very
    // Low pass.
    const document = await renderWith(projectWithStatus('Not met'))
    const tile = tradingRulesTile(document)

    expect(text(tile, '.govuk-tag')).toBe('Not met')
    expect(
      tile.querySelector('.govuk-tag').classList.contains('govuk-tag--red')
    ).toBe(true)
  })

  test('shows no status when the backend returns no verdict', async () => {
    const document = await renderWith(projectWithStatus(null))

    expect(tilesByHeading(document, 'Trading Rules')).toHaveLength(1)
    expect(all(tradingRulesTile(document), '.govuk-tag')).toHaveLength(0)
  })
})
