import { _resetCreatedAreaReferenceCache } from '../post-intervention-habitat-details/created-edit-reference.js'
import { createServer } from '../server.js'
import { statusCodes } from '../common/constants.js'
import { wreck } from '../common/helpers/wreck-client.js'
import { tradingSummaryFigures } from '../common/test-helpers/trading-rules.js'
import { all, parseHtml, text } from '../test-helpers/parse-html.js'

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
const PAGE_PATH = `/projects/${PROJECT_ID}/area-post-intervention`
const auth = {
  strategy: 'session',
  credentials: {
    sub: 'test-user',
    email: 'test@example.com',
    roles: ['aaa-bbb:bng completer:3']
  }
}

const retainedHabitat = {
  featureId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  ref: 'P-1',
  units: 24,
  sizeSquareMetres: 10000,
  broadType: 'Grassland',
  retentionCategory: 'Retained',
  proposed: {
    type: 'Lowland meadows',
    distinctiveness: 'V.High',
    distinctivenessScore: 8,
    condition: 'Good',
    conditionScore: 3
  }
}

const enhancedHabitat = {
  featureId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  ref: 'P-2',
  units: 1,
  sizeSquareMetres: 20000,
  retentionCategory: 'Enhanced',
  proposed: {
    // Post-intervention features nest broadType under proposed (unlike
    // baseline's flat field) — see enrich-post-intervention-area-habitat.js
    // in the backend.
    broadType: 'Grassland',
    type: 'Modified grassland',
    distinctiveness: 'Low',
    distinctivenessScore: 2,
    condition: 'Moderate',
    conditionScore: 2,
    standardTimeToTargetCondition: '10',
    advanceYears: 1,
    delayYears: 0,
    finalTimeToTargetCondition: '9 years (0.7)',
    difficulty: 'Low',
    difficultyMultiplier: 1
  }
}

const createdTree = {
  featureId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  ref: 'T-1',
  units: 0.2,
  sizeSquareMetres: 163,
  broadType: 'Individual trees',
  retentionCategory: 'Created',
  proposed: {
    type: 'Urban tree',
    distinctiveness: 'Medium',
    distinctivenessScore: 4,
    condition: 'Good',
    conditionScore: 3,
    standardTimeToTargetCondition: '5',
    advanceYears: 0,
    delayYears: 0,
    finalTimeToTargetCondition: '5 years (1)',
    difficulty: 'Low',
    difficultyMultiplier: 1
  }
}

const populatedProject = {
  project: {
    name: 'Riverbank restoration',
    baseline: {
      habitats: [{}],
      habitatSizes: {
        site: { totalSquareMetres: 30000 },
        areaHabitats: { totalSquareMetres: 30049.9 }
      },
      units: { habitatsTotal: 24, treesTotal: 0.2 }
    },
    postIntervention: {
      ...tradingSummaryFigures('areaHabitats'),
      habitats: [retainedHabitat, enhancedHabitat],
      trees: [createdTree],
      habitatSizes: {
        site: { totalSquareMetres: 30000 },
        areaHabitats: { totalSquareMetres: 30163 }
      },
      units: {
        habitatsTotal: 25,
        treesTotal: 0.2,
        habitatsNetUnitChange: 0.68,
        habitatsNetUnitChangePercentage: 2.8
      }
    }
  }
}

describe('area post intervention', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  beforeEach(() => {
    _resetCreatedAreaReferenceCache()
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
      '<h1 class="govuk-heading-xl govuk-!-margin-bottom-0">Post intervention for area habitats</h1>'
    )
    expect(result).toContain(
      '<h2 class="govuk-heading-m">Area habitat results</h2>'
    )
    expect(result).toContain(
      '<h2 class="govuk-heading-m">Area habitat details</h2>'
    )
  })

  test('renders an incomplete created pond with distinctiveness, saved significance and zero units', async () => {
    const project = structuredClone(populatedProject)
    project.project.postIntervention.habitats = [
      {
        featureId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
        ref: 'P2-7',
        retentionCategory: 'Created',
        units: null,
        status: 'Incomplete',
        sizeSquareMetres: 242.8732997,
        proposed: {
          broadType: 'Lakes',
          type: 'Ponds (non-priority habitat)',
          condition: null,
          strategicSignificance: 'Low',
          strategicSignificanceCategory: null,
          strategicSignificanceScore: null,
          distinctiveness: null,
          distinctivenessScore: null
        }
      }
    ]
    const snapshot = structuredClone(project)
    vi.mocked(wreck.get).mockImplementation(async (url) => ({
      res: { statusCode: statusCodes.ok },
      payload: url.endsWith('/reference/area-creation')
        ? {
            habitatTypes: [
              {
                name: 'Ponds (non-priority habitat)',
                broad: 'Lakes',
                distinctiveness: 'Medium',
                distinctivenessScore: 4
              }
            ],
            strategicSignificance: [
              { value: 'Low', score: 1 },
              { value: 'High', score: 1.15 }
            ],
            timeMultipliers: {}
          }
        : project
    }))
    const response = await server.inject({
      method: 'GET',
      url: PAGE_PATH,
      auth
    })
    expect(response.statusCode).toBe(statusCodes.ok)
    const document = parseHtml(response.result)
    const [row] = all(document, '#created tbody tr').filter(
      (row) => row.querySelector('a').textContent === 'P2-7'
    )
    const columns = all(document, '#created thead th').map((el) =>
      el.textContent.trim()
    )
    const cell = (label) => all(row, 'td')[columns.indexOf(label)]
    expect(cell('Units').textContent.trim()).toBe('0.00')
    expect(cell('Units').getAttribute('data-sort-value')).toBe('0')
    expect(cell('Distinctiveness').textContent.trim()).toBe('Medium (4)')
    expect(cell('Strategic significance').textContent.trim()).toBe('Low (1)')
    expect(cell('Target condition').textContent.trim()).toBe('')
    expect(project).toEqual(snapshot)
  })

  test('still renders an incomplete created pond with zero units when the creation reference is unavailable', async () => {
    const project = structuredClone(populatedProject)
    project.project.postIntervention.habitats = [
      {
        featureId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
        ref: 'P2-7',
        retentionCategory: 'Created',
        units: null,
        status: 'Incomplete',
        sizeSquareMetres: 242.8732997,
        proposed: {
          broadType: 'Lakes',
          type: 'Ponds (non-priority habitat)',
          strategicSignificance: 'Low',
          distinctiveness: null,
          distinctivenessScore: null
        }
      }
    ]
    vi.mocked(wreck.get).mockImplementation(async (url) =>
      url.endsWith('/reference/area-creation')
        ? { res: { statusCode: statusCodes.internalServerError }, payload: {} }
        : { res: { statusCode: statusCodes.ok }, payload: project }
    )
    const response = await server.inject({
      method: 'GET',
      url: PAGE_PATH,
      auth
    })
    expect(response.statusCode).toBe(statusCodes.ok)
    const document = parseHtml(response.result)
    const [row] = all(document, '#created tbody tr').filter(
      (row) => row.querySelector('a').textContent === 'P2-7'
    )
    const columns = all(document, '#created thead th').map((el) =>
      el.textContent.trim()
    )
    const cell = (label) => all(row, 'td')[columns.indexOf(label)]
    expect(cell('Units').textContent.trim()).toBe('0.00')
    expect(cell('Distinctiveness').textContent.trim()).toBe('')
  })

  test('renders the upload action with a return URL back to this page', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: PAGE_PATH,
      auth
    })
    const href =
      `/projects/${PROJECT_ID}/upload-file?` +
      `returnUrl=%2Fprojects%2F${PROJECT_ID}%2Farea-post-intervention`

    expect(result).toContain(`href="${href}"`)
  })

  test('renders results tiles combining habitats and trees, with a baseline link', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: PAGE_PATH,
      auth
    })

    const document = parseHtml(result)
    const summary = all(document, '.app-unit-type-summary')
    const summaryText = text(document, '.app-unit-type-summary')
    const baselineLink = all(document, '.app-unit-type-summary a').filter(
      (link) => link.textContent.trim() === 'View on-site area baseline'
    )

    expect(summary).toHaveLength(1)
    expect(summaryText).toContain('2.80%')
    expect(summaryText).toContain('24.20 units')
    expect(summaryText).toContain('25.20 units')
    expect(summaryText).toContain('0.68 units')
    expect(baselineLink).toHaveLength(1)
    expect(baselineLink[0].getAttribute('href')).toBe(
      `/projects/${PROJECT_ID}/area-baseline`
    )
  })

  test('has no area habitats size section (BMD-1252)', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: PAGE_PATH,
      auth
    })

    const document = parseHtml(result)
    const headings = all(document, 'main h2').map((heading) =>
      heading.textContent.trim()
    )

    expect(headings).toEqual([
      'Area habitat results',
      'Area habitat details',
      'Intervention type'
    ])
    expect(result).not.toContain('Total baseline habitat area')
    expect(result).not.toContain('Total post intervention habitat area')
    expect(result).not.toContain('Site Area')
  })

  test('tags the Trading Rules tile with the area trading rules verdict', async () => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: {
        ...populatedProject,
        tradingRuleStatuses: { areaHabitats: { overall: 'Not met' } }
      }
    })

    const { result } = await server.inject({
      method: 'GET',
      url: PAGE_PATH,
      auth
    })

    const document = parseHtml(result)
    const [tradingRulesTile] = all(
      document,
      '.app-unit-type-summary__tile'
    ).filter((tile) => text(tile, 'h3').trim() === 'Trading Rules')

    expect(text(tradingRulesTile, '.govuk-tag--red')).toBe('Not met')
  })

  test('keeps the post-intervention results tile free of a self-link', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: PAGE_PATH,
      auth
    })

    expect(result).not.toContain('View on-site area post intervention')
    expect(result).not.toContain('View on-site post intervention')
  })

  test('marks Post-intervention as current and links the rest of the left nav', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: PAGE_PATH,
      auth
    })

    const document = parseHtml(result)
    const navigation = 'nav[aria-label="Project summary"]'

    expect(text(document, `${navigation} [aria-current="page"]`)).toBe(
      'Post intervention'
    )
    expect(
      all(document, `${navigation} a`)
        .find((link) => link.textContent === 'Summary')
        .getAttribute('href')
    ).toBe(`/projects/${PROJECT_ID}/project-summary`)
    expect(
      all(document, `${navigation} a`)
        .find((link) => link.textContent === 'Baseline')
        .getAttribute('href')
    ).toBe(`/projects/${PROJECT_ID}/area-baseline`)
  })

  test('links to the area trading summary from navigation and results after PI upload', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: PAGE_PATH,
      auth
    })
    const document = parseHtml(result)
    const tradingHref = `/projects/${PROJECT_ID}/area-trading-summary`
    const navigationLink = all(
      document,
      'nav[aria-label="Project summary"] a'
    ).find((link) => link.textContent === 'Trading rules')
    const resultsLink = all(document, '.app-unit-type-summary a').find(
      (link) => link.textContent === 'View area trading rules'
    )

    expect(navigationLink.getAttribute('href')).toBe(tradingHref)
    expect(resultsLink.getAttribute('href')).toBe(tradingHref)

    const destination = await server.inject({
      method: 'GET',
      url: resultsLink.getAttribute('href'),
      auth
    })
    expect(destination.statusCode).toBe(statusCodes.ok)
    expect(destination.result).toContain('Area habitats trading summary')
  })

  test('omits area trading summary links before PI upload', async () => {
    const baselineOnly = structuredClone(populatedProject)
    delete baselineOnly.project.postIntervention
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: baselineOnly
    })

    const { result } = await server.inject({
      method: 'GET',
      url: PAGE_PATH,
      auth
    })
    const document = parseHtml(result)

    expect(text(document, 'nav[aria-label="Project summary"]')).not.toContain(
      'Trading rules'
    )
    expect(text(document, '.app-unit-type-summary a')).not.toContain(
      'View area trading rules'
    )
  })

  test('shows Retained, Enhanced and Created GOV.UK tabs with habitats and trees split across them', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: PAGE_PATH,
      auth
    })

    const document = parseHtml(result)
    const labels = all(document, '.govuk-tabs .govuk-tabs__tab').map((link) =>
      link.textContent.trim()
    )

    expect(labels).toEqual(['Retained', 'Enhanced', 'Created'])
    expect(text(document, '#retained h3')).toBe('Retained area habitats')
    expect(text(document, '#enhanced h3')).toBe('Enhanced area habitats')
    expect(text(document, '#created h3')).toBe('Created area habitats')
    expect(text(document, '#retained tbody a')).toBe('P-1')
    expect(text(document, '#enhanced tbody a')).toBe('P-2')
    expect(text(document, '#created tbody a')).toBe('T-1')
  })

  test('lists a vertical area habitat in its retention tab, sized in hectares and square metres', async () => {
    const enhancedWall = {
      featureId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      ref: 'V-1',
      units: 0.16,
      sizeSquareMetres: 400,
      retentionCategory: 'Enhanced',
      baseline: {
        broadType: 'Urban',
        type: 'Facade-bound green wall',
        condition: 'Poor'
      },
      proposed: {
        broadType: 'Urban',
        type: 'Facade-bound green wall',
        distinctiveness: 'Low',
        distinctivenessScore: 2,
        condition: 'Moderate',
        conditionScore: 2
      }
    }
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: {
        project: {
          ...populatedProject.project,
          postIntervention: {
            ...populatedProject.project.postIntervention,
            verticalHabitats: [enhancedWall]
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
    const wallRow = all(document, '#enhanced tbody .govuk-table__row').filter(
      (row) => row.querySelector('a').textContent === 'V-1'
    )
    expect(wallRow).toHaveLength(1)
    expect(wallRow[0].querySelector('a').getAttribute('href')).toContain(
      `featureId=${enhancedWall.featureId}`
    )
    expect(wallRow[0].textContent).toContain('0.04ha')
    expect(wallRow[0].textContent).not.toContain('m²')
  })

  test('treats a project of only vertical area habitats as having a baseline', async () => {
    const wall = {
      featureId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
      ref: 'V-1',
      units: 0.16,
      sizeSquareMetres: 400,
      retentionCategory: 'Retained',
      proposed: {
        broadType: 'Urban',
        type: 'Facade-bound green wall',
        condition: 'Poor'
      }
    }
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: {
        project: {
          ...populatedProject.project,
          baseline: {
            ...populatedProject.project.baseline,
            habitats: [],
            trees: [],
            verticalHabitats: [wall]
          },
          postIntervention: {
            ...populatedProject.project.postIntervention,
            habitats: [],
            trees: [],
            verticalHabitats: [wall]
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
    const summaryText = text(document, '.app-unit-type-summary')
    const baselineLink = all(document, '.app-unit-type-summary a').find(
      (link) => link.textContent.trim() === 'View on-site area baseline'
    )
    expect(baselineLink.getAttribute('href')).toBe(
      `/projects/${PROJECT_ID}/area-baseline`
    )
    expect(summaryText).toContain('On-site post-intervention')
    expect(summaryText).toContain('2.80%')
  })

  test('shows the Broad habitat column for both habitat and tree rows', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: PAGE_PATH,
      auth
    })

    const document = parseHtml(result)
    const headings = (selector) =>
      all(document, selector).map((heading) => heading.textContent)

    expect(headings('#retained thead th')).toEqual([
      'Ref',
      'Status',
      'Units',
      'Size',
      'Broad habitat',
      'Habitat type',
      'Distinctiveness',
      'Condition',
      'Strategic significance'
    ])
    const targetAndTimeHeaders = [
      'Strategic significance',
      'Target condition',
      'Standard time to target',
      'Advance',
      'Delay',
      'Final time to target',
      'Standard difficulty',
      'Applied difficulty'
    ]
    expect(headings('#enhanced thead th')).toEqual([
      'Ref',
      'Status',
      'Units',
      'Size',
      'Broad habitat',
      'Habitat type',
      'Distinctiveness',
      ...targetAndTimeHeaders
    ])
    expect(headings('#created thead th')).toEqual([
      'Ref',
      'Status',
      'Units',
      'Size',
      'Broad habitat',
      'Habitat type',
      'Distinctiveness',
      ...targetAndTimeHeaders
    ])
    expect(text(document, '#retained tbody')).toContain('Grassland')
    expect(text(document, '#created tbody')).toContain('Individual trees')
  })

  test("shows each row's status as a tag after Ref on every tab (BMD-1102)", async () => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: {
        project: {
          ...populatedProject.project,
          postIntervention: {
            ...populatedProject.project.postIntervention,
            habitats: [
              { ...retainedHabitat, status: 'Complete' },
              { ...enhancedHabitat, status: 'Incomplete' }
            ],
            trees: [{ ...createdTree, status: 'Incomplete' }]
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
    const statusCell = (tab) =>
      all(document.querySelector(`#${tab} tbody .govuk-table__row`), 'td')[1]

    for (const tab of ['retained', 'enhanced', 'created']) {
      const heading = all(document, `#${tab} thead th`)[1]
      expect(heading.textContent).toBe('Status')
      expect(heading.getAttribute('data-sort-ties-by-ref')).toBe('true')
      expect(all(document, `#${tab} tfoot td`)[1].textContent).toBe('')
    }
    expect(text(statusCell('retained'), 'strong.govuk-tag--grey')).toBe(
      'Complete'
    )
    expect(text(statusCell('enhanced'), 'strong.govuk-tag--blue')).toBe(
      'Incomplete'
    )
    expect(text(statusCell('created'), 'strong.govuk-tag--blue')).toBe(
      'Incomplete'
    )
  })

  test('shows the area habitat totals row in hectares', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: PAGE_PATH,
      auth
    })

    const document = parseHtml(result)
    const retainedFooter = text(document, '#retained tfoot')

    expect(retainedFooter).toContain('Total')
    expect(retainedFooter).toContain('24.00')
    expect(retainedFooter).toContain('1ha')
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
      url: '/projects/not-a-uuid/area-post-intervention',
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
