import { createServer } from '../server.js'
import { statusCodes } from '../common/constants.js'
import { wreck } from '../common/helpers/wreck-client.js'
import {
  PROJECT_ID,
  auth,
  registerLinearBaselinePageTests
} from '../test-helpers/linear-baseline-page-suite.js'
import { all, parseHtml } from '../test-helpers/parse-html.js'

vi.mock('../common/helpers/wreck-client.js', () => ({
  wreck: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    put: vi.fn(),
    delete: vi.fn()
  }
}))

const featureFirst = {
  featureId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  ref: 'W-1',
  type: 'Ditch',
  condition: 'Moderate',
  conditionScore: 2,
  distinctiveness: 'Medium',
  distinctivenessScore: 4,
  units: 0.8,
  sizeMetres: 1234567.891
}

const featureSecond = {
  featureId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  ref: 'W-2',
  type: 'Rivers and streams',
  condition: 'Good',
  conditionScore: 3,
  distinctiveness: 'High',
  distinctivenessScore: 6,
  units: 1.2,
  sizeMetres: 1500
}

describe('watercourses baseline', () => {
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

  registerLinearBaselinePageTests({
    getServer: () => server,
    path: '/watercourses-baseline-summary',
    pageHeading: 'Baseline for watercourses',
    resultsHeading: 'Watercourses results',
    detailsHeading: 'Watercourses details',
    unitLabel: 'Watercourses',
    baselinePath: `/projects/${PROJECT_ID}/watercourses-baseline-summary`,
    summaryPath: '/watercourses-summary',
    habitatKey: 'watercourses',
    otherHabitatKey: 'hedgerows',
    otherLabel: 'Hedgerows',
    featureFirst,
    featureSecond,
    unitsTotalKey: 'watercoursesTotal'
  })

  test('renders watercourse feature types on the baseline page', async () => {
    const { result, statusCode } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/watercourses-baseline-summary`,
      auth
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('Ditch')
    expect(result).toContain('Rivers and streams')
  })

  // BMD-1206: default-site.gpkg's R006, 128.6m long, enhanced by a channel
  // drawn 143.9m long, as the Metric download enhances it. A share saved
  // with no units still shows "No data".
  test.each([
    [
      'by the length drawn',
      { status: 'Complete', savedUnits: 0.771605520019944 },
      '0.86 (0.1439403km)'
    ],
    [
      'with "No data" where its enhanced units were saved as none',
      { status: 'Incomplete', savedUnits: null },
      'No data'
    ]
  ])(
    'shows a watercourse enhanced by a longer channel %s',
    async (_label, { status, savedUnits }, enhancedCell) => {
      const r006 = {
        ...featureFirst,
        ref: 'R006',
        units: 0.771605520019944,
        sizeMetres: 128.600920003324
      }
      vi.mocked(wreck.get).mockResolvedValue({
        res: { statusCode: statusCodes.ok },
        payload: {
          project: {
            name: 'Riverbank restoration',
            baseline: { units: { watercoursesTotal: 1 }, watercourses: [r006] },
            postIntervention: {
              units: {},
              watercourses: [
                {
                  parentFeatureId: r006.featureId,
                  retentionCategory: 'Enhanced',
                  status,
                  sizeMetres: 143.94027647075023
                }
              ],
              baselineOutcomes: [
                {
                  layer: 'watercourses',
                  featureId: r006.featureId,
                  retained: { sizeMetres: 0, units: 0 },
                  enhanced: { sizeMetres: r006.sizeMetres, units: savedUnits },
                  lost: { sizeMetres: 0, units: 0 }
                }
              ]
            }
          }
        }
      })

      const { result } = await server.inject({
        method: 'GET',
        url: `/projects/${PROJECT_ID}/watercourses-baseline-summary`,
        auth
      })
      const document = parseHtml(result)
      const cells = all(document.querySelector('tbody tr'), 'td')
        .slice(-3)
        .map((cell) => cell.textContent.trim())

      expect(cells).toEqual(['0.00 (0.00km)', enhancedCell, '0.00 (0.00km)'])
    }
  )

  test('permanently redirects the previous baseline pathname to the canonical URL', async () => {
    const { headers, statusCode } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/watercourses-baseline`,
      auth
    })

    expect(statusCode).toBe(statusCodes.movedPermanently)
    expect(headers.location).toBe(
      `/projects/${PROJECT_ID}/watercourses-baseline-summary`
    )
  })
})

describe('watercourses baseline trading rules status', () => {
  let server

  const projectWithStatus = (overall) => ({
    project: {
      name: 'Riverbank restoration',
      baseline: {
        units: { watercoursesTotal: 2 },
        watercourses: [featureFirst]
      }
    },
    tradingRuleStatuses: {
      watercourses: { medium: 'Not met', low: 'Met', overall }
    }
  })

  const renderWith = async (payload) => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload
    })
    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/watercourses-baseline-summary`,
      auth
    })
    return parseHtml(result)
  }

  const tagsInTileByHeading = (document, heading) =>
    all(document, '.app-unit-type-summary__tile')
      .filter((tile) => tile.querySelector('h3')?.textContent === heading)
      .flatMap((tile) => all(tile, '.govuk-tag'))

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
    const tags = tagsInTileByHeading(document, 'Trading Rules')

    expect(tags.map((tag) => tag.textContent).join('')).toBe('Met')
    expect(tags.some((tag) => tag.classList.contains('govuk-tag--green'))).toBe(
      true
    )
  })

  test('shows Not met in the trading rules tile', async () => {
    const document = await renderWith(projectWithStatus('Not met'))
    const tags = tagsInTileByHeading(document, 'Trading Rules')

    expect(tags.map((tag) => tag.textContent).join('')).toBe('Not met')
    expect(tags.some((tag) => tag.classList.contains('govuk-tag--red'))).toBe(
      true
    )
  })

  test('shows no status when the backend returns no verdict', async () => {
    const document = await renderWith({
      ...projectWithStatus(null),
      tradingRuleStatuses: { watercourses: { overall: null } }
    })

    expect(tagsInTileByHeading(document, 'Trading Rules')).toHaveLength(0)
  })
})
