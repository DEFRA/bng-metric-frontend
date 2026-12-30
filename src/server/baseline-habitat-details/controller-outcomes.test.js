import { createServer } from '../server.js'
import { statusCodes } from '../common/constants.js'
import { wreck } from '../common/helpers/wreck-client.js'
import { primeCrumb } from '../common/test-helpers/csrf.js'
import { _resetReferenceCache } from './controller.js'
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

const authedAuth = {
  strategy: 'session',
  credentials: {
    sub: 'test-user',
    email: 'test@example.com',
    roles: ['aaa-bbb:bng completer:3']
  }
}

const projectId = 'aa0e8400-e29b-41d4-a716-446655440000'
const areaId = 'aa0e8400-e29b-41d4-a716-446655440001'
const hedgerowId = 'bb0e8400-e29b-41d4-a716-446655440012'
const watercourseId = 'cc0e8400-e29b-41d4-a716-446655440013'

const NO_DATA = 'No data'

const area = {
  featureId: areaId,
  ref: 'A1',
  type: 'Modified grassland',
  broadType: 'Grassland',
  distinctiveness: 'Low',
  distinctivenessScore: 2,
  condition: 'Good',
  sizeSquareMetres: 25000,
  units: 15,
  comment: 'Area note'
}
const hedgerow = {
  featureId: hedgerowId,
  ref: 'H1',
  type: 'Native hedgerow',
  distinctiveness: 'Low',
  distinctivenessScore: 2,
  condition: 'Good',
  sizeMetres: 1000,
  units: 4,
  comment: 'Hedge note'
}
const watercourse = {
  featureId: watercourseId,
  ref: 'W1',
  type: 'Ditches',
  distinctiveness: 'Medium',
  distinctivenessScore: 4,
  condition: 'Good',
  watercourseEncroachment: 'Minor',
  riparianEncroachment: 'Major/Major',
  sizeMetres: 500,
  units: 2,
  comment: 'Ditch note'
}

// What the post-intervention habitats keep, enhance and lose of each, as the
// import saves it: the three add up to the habitat's size and units.
const baselineOutcomes = [
  {
    layer: 'habitats',
    featureId: areaId,
    retained: { sizeSquareMetres: 10000, units: 6 },
    enhanced: { sizeSquareMetres: 7500, units: 4.5 },
    lost: { sizeSquareMetres: 7500, units: 4.5 }
  },
  {
    layer: 'hedgerows',
    featureId: hedgerowId,
    retained: { sizeMetres: 500, units: 2 },
    enhanced: { sizeMetres: 250, units: 1 },
    lost: { sizeMetres: 250, units: 1 }
  },
  {
    layer: 'watercourses',
    featureId: watercourseId,
    retained: { sizeMetres: 200, units: 0.8 },
    enhanced: { sizeMetres: 300, units: 1.2 },
    lost: { sizeMetres: 0, units: 0 }
  }
]

const projectWithPostIntervention = (postIntervention = {}) => ({
  project: {
    name: 'Greenfield Meadow Restoration',
    baseline: {},
    postIntervention: { units: {}, baselineOutcomes, ...postIntervention }
  }
})
const projectWithoutPostIntervention = {
  project: { name: 'Greenfield Meadow Restoration', baseline: {} }
}

const referencePayloads = [
  [
    '/reference/habitat-types-by-broad',
    {
      Grassland: [
        {
          name: 'Modified grassland',
          distinctiveness: 'Low',
          distinctivenessScore: 2
        }
      ]
    }
  ],
  [
    '/reference/trading-rules',
    {
      Low: 'Same distinctiveness or better habitat required ≥',
      Medium:
        'Same broad habitat or a higher distinctiveness habitat required (≥)'
    }
  ],
  [
    '/reference/hedgerow-types',
    [
      {
        name: 'Native hedgerow',
        distinctiveness: 'Low',
        distinctivenessScore: 2
      }
    ]
  ],
  [
    '/reference/watercourse-types',
    [{ name: 'Ditches', distinctiveness: 'Medium', distinctivenessScore: 4 }]
  ],
  [
    '/reference/watercourse-encroachments',
    {
      watercourse: ['No Encroachment', 'Minor', 'Major', 'N/A - Culvert'],
      riparian: [
        'No Encroachment',
        'Minor/Minor',
        'Major/Major',
        'N/A - Culvert'
      ]
    }
  ]
]

function serve(project) {
  const payloads = [
    [
      `/projects/${projectId}/features/${areaId}`,
      { type: 'habitat', feature: area }
    ],
    [
      `/projects/${projectId}/features/${hedgerowId}`,
      { type: 'hedgerow', feature: hedgerow }
    ],
    [
      `/projects/${projectId}/features/${watercourseId}`,
      { type: 'watercourse', feature: watercourse }
    ],
    [`/projects/${projectId}`, project],
    ...referencePayloads
  ]
  vi.mocked(wreck.get).mockImplementation((u) => {
    if (u.includes('/reference/conditions')) {
      return Promise.resolve({
        res: { statusCode: statusCodes.ok },
        payload: [
          { condition: 'Good', score: 3 },
          { condition: 'Poor', score: 1 }
        ]
      })
    }
    // The watercourse trading rules are asked for with a query string.
    const path = u.split('?')[0]
    const match = payloads.find(([suffix]) => path.endsWith(suffix))
    return Promise.resolve(
      match
        ? { res: { statusCode: statusCodes.ok }, payload: match[1] }
        : { res: { statusCode: statusCodes.notFound }, payload: null }
    )
  })
}

const OUTCOME_TABLE = '[data-testid="baseline-outcomes"]'

/** Every element matching `selector` inside the outcomes table. */
const inOutcomeTable = (document, selector) =>
  all(document, `${OUTCOME_TABLE} ${selector}`)

const headingsOf = (document) =>
  inOutcomeTable(document, 'thead th').map((el) => el.textContent.trim())

/** The table's body rows as [label, value] pairs. */
const rowsOf = (document) =>
  inOutcomeTable(document, 'tbody tr').map((row) =>
    Array.from(row.children).map((cell) => cell.textContent.trim())
  )

describe('#baselineHabitatDetails - retained, enhanced and lost (BMD-1205)', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  beforeEach(() => {
    _resetReferenceCache()
    serve(projectWithPostIntervention())
  })

  afterEach(() => {
    vi.mocked(wreck.get).mockReset()
    vi.mocked(wreck.put).mockReset()
  })

  const get = async (featureId) => {
    const { statusCode, result } = await server.inject({
      method: 'GET',
      url: `/baseline-habitat-details?featureId=${featureId}&projectId=${projectId}`,
      auth: authedAuth
    })
    expect(statusCode).toBe(statusCodes.ok)
    return parseHtml(result)
  }

  it('AC1: shows an area habitat’s units and hectares retained, enhanced and lost', async () => {
    const document = await get(areaId)

    expect(headingsOf(document)).toEqual(['Intervention', 'Units (hectares)'])
    expect(rowsOf(document)).toEqual([
      ['Retained', '6.00 (1ha)'],
      ['Enhanced', '4.50 (0.75ha)'],
      ['Lost', '4.50 (0.75ha)']
    ])
  })

  it('AC2: shows a hedgerow’s in kilometres', async () => {
    const document = await get(hedgerowId)

    expect(headingsOf(document)).toEqual(['Intervention', 'Units (kilometres)'])
    expect(rowsOf(document)).toEqual([
      ['Retained', '2.00 (0.5km)'],
      ['Enhanced', '1.00 (0.25km)'],
      ['Lost', '1.00 (0.25km)']
    ])
  })

  it('AC3: shows a watercourse’s in kilometres, with zeroes where nothing is lost', async () => {
    const document = await get(watercourseId)

    expect(headingsOf(document)).toEqual(['Intervention', 'Units (kilometres)'])
    expect(rowsOf(document)).toEqual([
      ['Retained', '0.80 (0.2km)'],
      ['Enhanced', '1.20 (0.3km)'],
      ['Lost', '0.00 (0.00km)']
    ])
  })

  it.each([
    ['an area habitat', areaId],
    ['a hedgerow', hedgerowId],
    ['a watercourse', watercourseId]
  ])(
    'places the table on %s below the units and above Supporting information',
    async (_name, featureId) => {
      const document = await get(featureId)
      const html = document.documentElement.outerHTML
      const unitsAt = html.indexOf('Units in this habitat')
      const tableAt = html.indexOf('data-testid="baseline-outcomes"')
      const supportingAt = html.indexOf('Supporting information')

      expect(all(document, OUTCOME_TABLE)).toHaveLength(1)
      expect(unitsAt).toBeGreaterThan(-1)
      expect(tableAt).toBeGreaterThan(unitsAt)
      expect(supportingAt).toBeGreaterThan(tableAt)
    }
  )

  it('heads each row with its label, the figures left-aligned under theirs, as designed', async () => {
    const document = await get(areaId)
    const rows = inOutcomeTable(document, 'tbody tr')

    expect(
      rows.map((row) => row.firstElementChild.matches('th[scope="row"]'))
    ).toEqual([true, true, true])
    expect(
      inOutcomeTable(document, '.govuk-table__header--numeric')
    ).toHaveLength(0)
    expect(
      inOutcomeTable(document, '.govuk-table__cell--numeric')
    ).toHaveLength(0)
  })

  it('AC5: shows "No data" with the size for enhanced and lost units while an enhanced habitat is incomplete', async () => {
    serve(
      projectWithPostIntervention({
        habitats: [
          {
            featureId: 'pi-enhanced',
            parentFeatureId: areaId,
            retentionCategory: 'Enhanced',
            status: 'Incomplete',
            sizeSquareMetres: 7500
          }
        ]
      })
    )

    const document = await get(areaId)

    expect(rowsOf(document)).toEqual([
      ['Retained', '6.00 (1ha)'],
      ['Enhanced', 'No data (0.75ha)'],
      ['Lost', 'No data (0.75ha)']
    ])
  })

  describe('with no post-intervention data uploaded', () => {
    beforeEach(() => {
      serve(projectWithoutPostIntervention)
    })

    it.each([
      ['an area habitat', areaId, 'Units (hectares)'],
      ['a hedgerow', hedgerowId, 'Units (kilometres)'],
      ['a watercourse', watercourseId, 'Units (kilometres)']
    ])(
      'AC4: shows the table on %s with "No data" in each row',
      async (_name, featureId, heading) => {
        const document = await get(featureId)

        expect(headingsOf(document)).toEqual(['Intervention', heading])
        expect(rowsOf(document)).toEqual([
          ['Retained', NO_DATA],
          ['Enhanced', NO_DATA],
          ['Lost', NO_DATA]
        ])
      }
    )

    it('AC4: shows the table on the editable page, outside the form’s fields', async () => {
      const document = await get(areaId)

      expect(all(document, 'form#habitat-details-form')).toHaveLength(1)
      expect(
        inOutcomeTable(document, ':is(input, select, textarea)')
      ).toHaveLength(0)
    })

    it('AC8: still shows "No data" when changed values are submitted and shown again', async () => {
      const crumb = await primeCrumb(server)
      // A blank reference where one is saved is refused, so the changed
      // condition is shown again unsaved.
      const { statusCode, result } = await server.inject({
        method: 'POST',
        url: '/baseline-habitat-details',
        auth: authedAuth,
        headers: { cookie: crumb.cookie },
        payload: {
          projectId,
          featureId: areaId,
          habitatRef: '',
          broadHabitat: 'Grassland',
          habitatType: 'Modified grassland',
          condition: 'Poor',
          crumb: crumb.token
        }
      })
      const document = parseHtml(result)

      expect(statusCode).toBe(statusCodes.badRequest)
      expect(wreck.put).not.toHaveBeenCalled()
      expect(all(document, '.govuk-error-summary')).toHaveLength(1)
      expect(rowsOf(document)).toEqual([
        ['Retained', NO_DATA],
        ['Enhanced', NO_DATA],
        ['Lost', NO_DATA]
      ])
    })
  })
})
