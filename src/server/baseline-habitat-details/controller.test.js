import Boom from '@hapi/boom'
import { load } from 'cheerio'

import {
  REQUIRED_ELEMENT_IDS_AREA,
  REQUIRED_ELEMENT_IDS_HEDGEROW
} from '../../client/javascripts/baseline-habitat-details.js'
import { createServer } from '../server.js'
import { statusCodes } from '../common/constants.js'
import {
  COMMENT_INVALID_CHARACTERS_ERROR,
  COMMENT_TOO_LONG_ERROR,
  MAX_COMMENT_LENGTH
} from '../common/helpers/habitat-comment.js'
import { wreck } from '../common/helpers/wreck-client.js'
import { primeCrumb } from '../common/test-helpers/csrf.js'
import { _resetReferenceCache } from './controller.js'

vi.mock('../common/helpers/wreck-client.js', () => ({
  wreck: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    put: vi.fn(),
    delete: vi.fn()
  }
}))

const authCredentials = {
  sub: 'test-user',
  email: 'test@example.com',
  roles: ['aaa-bbb:bng completer:3']
}

const authedAuth = {
  strategy: 'session',
  credentials: authCredentials
}

const projectId = 'aa0e8400-e29b-41d4-a716-446655440000'
const habitatId = 'aa0e8400-e29b-41d4-a716-446655440001'
const postInterventionFeatureId = 'aa0e8400-e29b-41d4-a716-446655440002'
const url = `/baseline-habitat-details?featureId=${habitatId}&projectId=${projectId}`

const mockHabitat = {
  featureId: habitatId,
  ref: '12',
  // extract-baseline.js stores type as the short habitat-type name only;
  // the controller is responsible for reconstructing the "Broad - Type"
  // lookup key when calling the backend conditions endpoint.
  type: 'Modified grassland',
  broadType: 'Grassland',
  distinctiveness: 'Low',
  distinctivenessScore: 2,
  condition: 'Good',
  sizeSquareMetres: 25000,
  units: 15
}

const mockProject = { project: { name: 'Greenfield Meadow Restoration' } }
const mockHabitatTypesByBroad = {
  Cropland: [
    { name: 'Cereal crops', distinctiveness: 'Low', distinctivenessScore: 2 }
  ],
  Grassland: [
    { name: 'Bracken', distinctiveness: 'Low', distinctivenessScore: 2 },
    {
      name: 'Modified grassland',
      distinctiveness: 'Low',
      distinctivenessScore: 2
    }
  ],
  Urban: [
    {
      name: 'Developed land; sealed surface',
      distinctiveness: 'V.Low',
      distinctivenessScore: 0
    }
  ]
}
const mockConditions = [
  { condition: 'Good', score: 3 },
  { condition: 'Fairly Good', score: 2.5 },
  { condition: 'Moderate', score: 2 },
  { condition: 'Fairly Poor', score: 1.5 },
  { condition: 'Poor', score: 1 }
]
const mockTradingRules = {
  'V.High': 'Same habitat required - bespoke compensation option',
  High: 'Same habitat required =',
  Medium: 'Same broad habitat or a higher distinctiveness habitat required (≥)',
  Low: 'Same distinctiveness or better habitat required ≥',
  'V.Low': 'Compensation Not Required'
}

function routeWreck(suffix) {
  if (suffix.endsWith(`/projects/${projectId}/features/${habitatId}`)) {
    return {
      res: { statusCode: 200 },
      payload: { type: 'habitat', feature: mockHabitat }
    }
  }
  if (suffix.endsWith(`/projects/${projectId}`)) {
    return { res: { statusCode: 200 }, payload: mockProject }
  }
  if (suffix.endsWith('/reference/habitat-types-by-broad')) {
    return { res: { statusCode: 200 }, payload: mockHabitatTypesByBroad }
  }
  if (suffix.includes('/reference/conditions')) {
    return { res: { statusCode: 200 }, payload: mockConditions }
  }
  if (suffix.endsWith('/reference/trading-rules')) {
    return { res: { statusCode: 200 }, payload: mockTradingRules }
  }
  return { res: { statusCode: 404 }, payload: null }
}

describe('#baselineHabitatDetails - GET', () => {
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
    vi.mocked(wreck.get).mockImplementation((u) =>
      Promise.resolve(routeWreck(u))
    )
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  test('Renders the page heading with the habitat reference', async () => {
    const { result, statusCode } = await server.inject({
      method: 'GET',
      url,
      auth: authedAuth
    })
    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('Habitat 12')
  })

  test('Renders the project name caption', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url,
      auth: authedAuth
    })
    expect(result).toContain('Greenfield Meadow Restoration')
  })

  test('Renders the Baseline details section heading', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url,
      auth: authedAuth
    })
    expect(result).toContain('Baseline details')
  })

  test('Renders area in hectares (2.5 from 25,000 m²)', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url,
      auth: authedAuth
    })
    expect(result).toContain('2.5')
  })

  test('Renders distinctiveness as "band (score)"', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url,
      auth: authedAuth
    })
    expect(result).toContain('Low (2)')
  })

  test('Renders fixed strategic significance Low (1)', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url,
      auth: authedAuth
    })
    expect(result).toContain('Low (1)')
  })

  test('Renders the trading rule text for the habitat distinctiveness', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url,
      auth: authedAuth
    })
    expect(result).toContain('Same distinctiveness or better habitat required')
  })

  test('Renders the persisted habitat.units value to 2 decimal places', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url,
      auth: authedAuth
    })
    expect(result).toContain('15.00')
  })

  test('Renders an empty habitat units cell when habitat.units is missing', async () => {
    vi.mocked(wreck.get).mockImplementation((u) => {
      if (u.endsWith(`/projects/${projectId}/features/${habitatId}`)) {
        const { units, ...withoutUnits } = mockHabitat
        return Promise.resolve({
          res: { statusCode: 200 },
          payload: { type: 'habitat', feature: withoutUnits }
        })
      }
      return Promise.resolve(routeWreck(u))
    })

    const { result } = await server.inject({
      method: 'GET',
      url,
      auth: authedAuth
    })
    // No "15.00" (would only render if local compute were still in place),
    // and no "0.00" (we deliberately avoid showing a fabricated zero).
    expect(result).not.toContain('15.00')
    expect(result).not.toContain('0.00')
  })

  test('Renders all three select dropdowns', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url,
      auth: authedAuth
    })
    expect(result).toContain('id="broadHabitat"')
    expect(result).toContain('id="habitatType"')
    expect(result).toContain('id="condition"')
  })

  test('Renders the "Units in this habitat" row label', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url,
      auth: authedAuth
    })
    expect(result).toContain('Units in this habitat')
  })

  test('Pre-selects the saved condition even when the stored value carries a "N. " prefix', async () => {
    vi.mocked(wreck.get).mockImplementation((u) => {
      if (u.endsWith(`/projects/${projectId}/features/${habitatId}`)) {
        return Promise.resolve({
          res: { statusCode: 200 },
          payload: {
            type: 'habitat',
            feature: { ...mockHabitat, condition: '3. Moderate' }
          }
        })
      }
      return Promise.resolve(routeWreck(u))
    })

    const { result } = await server.inject({
      method: 'GET',
      url,
      auth: authedAuth
    })
    expect(result).toContain('<option value="Moderate" selected>')
    expect(result).not.toContain('<option value="" selected>Choose condition')
  })

  test('Renders habitat-type options with the type name and selects the persisted type', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url,
      auth: authedAuth
    })

    expect(result).not.toContain('[object Object]')
    expect(result).toContain('<option value="Bracken">Bracken</option>')
    expect(result).toContain(
      '<option value="Modified grassland" selected>Modified grassland</option>'
    )
  })

  test('Renders Save button and Cancel link', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url,
      auth: authedAuth
    })
    expect(result).toContain('Save')
    expect(result).toContain(`href="/projects/${projectId}/area-baseline"`)
  })

  test('Renders Back link to the Habitat List page', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url,
      auth: authedAuth
    })
    expect(result).toContain(`href="/projects/${projectId}/area-baseline"`)
  })

  test('Renders Back link to the referring post-intervention habitat details page', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url,
      headers: {
        host: 'localhost',
        referer: `http://localhost/post-intervention-habitat-details?featureId=${postInterventionFeatureId}&projectId=${projectId}`
      },
      auth: authedAuth
    })
    expect(result).toContain(
      `href="/post-intervention-habitat-details?featureId=${postInterventionFeatureId}&amp;projectId=${projectId}"`
    )
  })

  test('Ignores a post-intervention referrer from another host', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url,
      headers: {
        host: 'localhost',
        referer: `https://example.com/post-intervention-habitat-details?featureId=${postInterventionFeatureId}&projectId=${projectId}`
      },
      auth: authedAuth
    })
    expect(result).toContain(`href="/projects/${projectId}/area-baseline"`)
  })

  test('Renders Cancel link to the referring post-intervention habitat details page', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url,
      headers: {
        host: 'localhost',
        referer: `http://localhost/post-intervention-habitat-details?featureId=${postInterventionFeatureId}&projectId=${projectId}`
      },
      auth: authedAuth
    })
    expect(result).toContain(
      `href="/post-intervention-habitat-details?featureId=${postInterventionFeatureId}&amp;projectId=${projectId}"`
    )
  })

  test('Ignores a post-intervention referrer from another host for the Cancel link', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url,
      headers: {
        host: 'localhost',
        referer: `https://example.com/post-intervention-habitat-details?featureId=${postInterventionFeatureId}&projectId=${projectId}`
      },
      auth: authedAuth
    })
    expect(result).toContain(`href="/projects/${projectId}/area-baseline"`)
  })

  test('Calls the conditions endpoint with the combined "Broad - Type" key', async () => {
    await server.inject({
      method: 'GET',
      url,
      auth: authedAuth
    })

    const conditionCall = vi
      .mocked(wreck.get)
      .mock.calls.find(([u]) => u.includes('/reference/conditions'))
    expect(conditionCall).toBeDefined()
    expect(conditionCall[0]).toContain(
      `habitatType=${encodeURIComponent('Grassland - Modified grassland')}`
    )
  })

  test('Returns 404 when backend reports habitat not found', async () => {
    vi.mocked(wreck.get).mockImplementation((u) => {
      if (u.includes(`/features/${habitatId}`)) {
        return Promise.reject(Boom.notFound('not found'))
      }
      return Promise.resolve(routeWreck(u))
    })

    const { statusCode } = await server.inject({
      method: 'GET',
      url,
      auth: authedAuth
    })
    expect(statusCode).toBe(statusCodes.notFound)
  })

  test('Re-throws non-404 errors from the habitat fetch rather than masking as 404', async () => {
    vi.mocked(wreck.get).mockImplementation((u) => {
      if (u.includes(`/features/${habitatId}`)) {
        return Promise.reject(Boom.badGateway('upstream broken'))
      }
      return Promise.resolve(routeWreck(u))
    })

    const { statusCode } = await server.inject({
      method: 'GET',
      url,
      auth: authedAuth
    })
    expect(statusCode).toBe(statusCodes.badGateway)
  })

  test('Falls back to "Project" caption when the project fetch fails', async () => {
    vi.mocked(wreck.get).mockImplementation((u) => {
      if (u.endsWith(`/projects/${projectId}`)) {
        return Promise.reject(new Error('boom'))
      }
      return Promise.resolve(routeWreck(u))
    })

    const { statusCode, result } = await server.inject({
      method: 'GET',
      url,
      auth: authedAuth
    })
    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('Project')
  })

  test('Falls back to "Project" caption when payload has no project name', async () => {
    vi.mocked(wreck.get).mockImplementation((u) => {
      if (u.endsWith(`/projects/${projectId}`)) {
        return Promise.resolve({
          res: { statusCode: 200 },
          payload: { project: {} }
        })
      }
      return Promise.resolve(routeWreck(u))
    })

    const { statusCode, result } = await server.inject({
      method: 'GET',
      url,
      auth: authedAuth
    })
    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('Project')
    expect(result).not.toContain('Greenfield')
  })

  test('Falls back to empty habitat-types when the broad is unknown to the reference data', async () => {
    vi.mocked(wreck.get).mockImplementation((u) => {
      if (u.endsWith(`/projects/${projectId}/features/${habitatId}`)) {
        return Promise.resolve({
          res: { statusCode: 200 },
          payload: {
            type: 'habitat',
            feature: { ...mockHabitat, broadType: 'Unknown broad' }
          }
        })
      }
      return Promise.resolve(routeWreck(u))
    })

    const { statusCode } = await server.inject({
      method: 'GET',
      url,
      auth: authedAuth
    })
    expect(statusCode).toBe(statusCodes.ok)
  })

  test('Falls back to empty trading rule when the band has no entry in the rules map', async () => {
    vi.mocked(wreck.get).mockImplementation((u) => {
      if (u.endsWith(`/projects/${projectId}/features/${habitatId}`)) {
        return Promise.resolve({
          res: { statusCode: 200 },
          payload: {
            type: 'habitat',
            feature: { ...mockHabitat, distinctiveness: 'NotInRulesMap' }
          }
        })
      }
      return Promise.resolve(routeWreck(u))
    })

    const { result, statusCode } = await server.inject({
      method: 'GET',
      url,
      auth: authedAuth
    })
    expect(statusCode).toBe(statusCodes.ok)
    // Cell is rendered but empty when the band has no trading-rule entry
    expect(result).toContain('<span id="tradingRuleDisplay"></span>')
  })

  test('Renders blank habitat reference when ref is missing on the document', async () => {
    vi.mocked(wreck.get).mockImplementation((u) => {
      if (u.endsWith(`/projects/${projectId}/features/${habitatId}`)) {
        const { ref, ...withoutRef } = mockHabitat
        return Promise.resolve({
          res: { statusCode: 200 },
          payload: { type: 'habitat', feature: withoutRef }
        })
      }
      return Promise.resolve(routeWreck(u))
    })

    const { statusCode, result } = await server.inject({
      method: 'GET',
      url,
      auth: authedAuth
    })
    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('Habitat ')
    expect(result).not.toContain('Habitat 12')
  })

  test('Renders blank distinctiveness when the habitat has no broadType / type', async () => {
    vi.mocked(wreck.get).mockImplementation((u) => {
      if (u.endsWith(`/projects/${projectId}/features/${habitatId}`)) {
        return Promise.resolve({
          res: { statusCode: 200 },
          payload: {
            type: 'habitat',
            feature: {
              featureId: habitatId,
              ref: '99',
              type: null,
              broadType: null,
              distinctiveness: null,
              distinctivenessScore: null,
              condition: null,
              sizeSquareMetres: null
            }
          }
        })
      }
      return Promise.resolve(routeWreck(u))
    })

    const { statusCode, result } = await server.inject({
      method: 'GET',
      url,
      auth: authedAuth
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('Habitat 99')
    // distinctiveness display should be blank when both pieces are absent
    expect(result).not.toContain('Low (2)')

    // Condition lookup still skipped without a habitat type, but habitat-types
    // are fetched for every broad so the client-side dropdown JS has the data
    // to populate the type dropdown when the user picks a broad.
    const calls = vi.mocked(wreck.get).mock.calls.map(([u]) => u)
    expect(calls.some((u) => u.includes('/reference/conditions'))).toBe(false)
  })

  test('Embeds the habitat-types reference data for the client-side dropdown JS', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url,
      auth: authedAuth
    })
    expect(result).toContain('id="bhd-reference-data"')
    // Each habitat type should appear in the embedded JSON, with its parent
    // broad annotated on the entry.
    expect(result).toContain('Modified grassland')
    expect(result).toContain('Cereal crops')
    expect(result).toContain('habitatTypes')
    expect(result).toContain('"broad":"Grassland"')
    expect(result).toContain('tradingRulesByBand')
  })

  test('Includes a default "Choose ..." option for each dropdown', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url,
      auth: authedAuth
    })
    expect(result).toContain('Choose broad habitat')
    expect(result).toContain('Choose habitat type')
    expect(result).toContain('Choose condition')
  })

  test.each(REQUIRED_ELEMENT_IDS_AREA)(
    'Renders id="%s" so the client JS can find it',
    async (id) => {
      const { result } = await server.inject({
        method: 'GET',
        url,
        auth: authedAuth
      })
      expect(result).toContain(`id="${id}"`)
    }
  )
})

describe('#baselineHabitatDetails - validation', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  test('Rejects missing featureId', async () => {
    const { statusCode } = await server.inject({
      method: 'GET',
      url: `/baseline-habitat-details?projectId=${projectId}`,
      auth: authedAuth
    })
    expect(statusCode).toBe(statusCodes.badRequest)
  })

  test('Rejects non-UUID featureId', async () => {
    const { statusCode } = await server.inject({
      method: 'GET',
      url: `/baseline-habitat-details?featureId=not-a-uuid&projectId=${projectId}`,
      auth: authedAuth
    })
    expect(statusCode).toBe(statusCodes.badRequest)
  })
})

describe('#baselineHabitatDetails - GET (hedgerow strategy)', () => {
  let server

  const hedgerowId = 'bb0e8400-e29b-41d4-a716-446655440002'
  const hedgerowUrl = `/baseline-habitat-details?featureId=${hedgerowId}&projectId=${projectId}`
  const mockHedgerow = {
    featureId: hedgerowId,
    ref: 'H1',
    type: 'Native hedgerow',
    distinctiveness: 'Low',
    distinctivenessScore: 2,
    condition: 'Good',
    sizeMetres: 1234.567,
    units: 8
  }
  const mockHedgerowTypes = [
    {
      name: 'Native hedgerow',
      distinctiveness: 'Low',
      distinctivenessScore: 2
    }
  ]
  const mockHedgerowConditions = [
    { condition: 'Good', score: 3 },
    { condition: 'Moderate', score: 2 },
    { condition: 'Poor', score: 1 }
  ]

  function routeHedgerowWreck(suffix) {
    if (suffix.endsWith(`/projects/${projectId}/features/${hedgerowId}`)) {
      return {
        res: { statusCode: 200 },
        payload: { type: 'hedgerow', feature: mockHedgerow }
      }
    }
    if (suffix.endsWith(`/projects/${projectId}`)) {
      return { res: { statusCode: 200 }, payload: mockProject }
    }
    if (suffix.endsWith('/reference/hedgerow-types')) {
      return { res: { statusCode: 200 }, payload: mockHedgerowTypes }
    }
    if (suffix.includes('/reference/conditions')) {
      return { res: { statusCode: 200 }, payload: mockHedgerowConditions }
    }
    if (suffix.endsWith('/reference/trading-rules')) {
      return { res: { statusCode: 200 }, payload: mockTradingRules }
    }
    return { res: { statusCode: 404 }, payload: null }
  }

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  beforeEach(() => {
    _resetReferenceCache()
    vi.mocked(wreck.get).mockImplementation((u) =>
      Promise.resolve(routeHedgerowWreck(u))
    )
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  test('Renders the page heading with "Hedgerow" + the hedgerow reference', async () => {
    const { result, statusCode } = await server.inject({
      method: 'GET',
      url: hedgerowUrl,
      auth: authedAuth
    })
    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('Hedgerow H1')
  })

  test('Renders length in km (not area in hectares) and labels the row "Length (km)"', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: hedgerowUrl,
      auth: authedAuth
    })
    expect(result).toContain('Length (km)')
    expect(result).not.toContain('Size (hectares)')
    expect(result).toContain('1.234567')
  })

  test('Renders the editable hedgerow reference holding the saved reference (BMD-1061)', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: hedgerowUrl,
      auth: authedAuth
    })
    expect(result).toMatch(/id="habitatRef" name="habitatRef"[^>]*value="H1"/)
    expect(result).toContain('Habitat reference')
  })

  test('Omits the Broad habitat row for hedgerows', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: hedgerowUrl,
      auth: authedAuth
    })
    expect(result).not.toContain('Broad habitat')
    expect(result).not.toContain('id="broadHabitat"')
  })

  test('Loads conditions from the hedgerow reference table (featureType=hedgerow)', async () => {
    await server.inject({
      method: 'GET',
      url: hedgerowUrl,
      auth: authedAuth
    })
    const conditionCall = vi
      .mocked(wreck.get)
      .mock.calls.find(([u]) => u.includes('/reference/conditions'))
    expect(conditionCall).toBeDefined()
    expect(conditionCall[0]).toContain('featureType=hedgerow')
    expect(conditionCall[0]).toContain(
      `habitatType=${encodeURIComponent('Native hedgerow')}`
    )
  })

  test('Back and Cancel links return to the Hedgerows tab of the habitat list', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: hedgerowUrl,
      auth: authedAuth
    })
    expect(result).toContain(`href="/projects/${projectId}/hedgerows-baseline"`)
  })

  test.each(REQUIRED_ELEMENT_IDS_HEDGEROW)(
    'Renders id="%s" so the client JS can find it',
    async (id) => {
      const { result } = await server.inject({
        method: 'GET',
        url: hedgerowUrl,
        auth: authedAuth
      })
      expect(result).toContain(`id="${id}"`)
    }
  )
})

describe('#baselineHabitatDetails - authentication', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  test('Redirects unauthenticated users', async () => {
    const { statusCode } = await server.inject({
      method: 'GET',
      url
    })
    expect(statusCode).toBe(302)
  })

  test('Redirects users without bng completer role', async () => {
    const { statusCode, headers } = await server.inject({
      method: 'GET',
      url,
      auth: {
        strategy: 'session',
        credentials: {
          sub: 'test-user',
          email: 'test@example.com',
          roles: ['aaa-bbb:other role:1']
        }
      }
    })
    expect(statusCode).toBe(302)
    expect(headers.location).toBe('/auth/forbidden')
  })
})

describe('#baselineHabitatDetails - POST', () => {
  let server
  let crumb

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  beforeEach(async () => {
    _resetReferenceCache()
    // A save that sends a reference reads the stored one first.
    vi.mocked(wreck.get).mockImplementation((u) =>
      Promise.resolve(routeWreck(u))
    )
    vi.mocked(wreck.put).mockResolvedValue({
      res: { statusCode: 200 },
      payload: {
        type: 'habitat',
        feature: { ...mockHabitat, units: 7.5, status: 'Complete' }
      }
    })
    crumb = await primeCrumb(server)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  test('Saves area habitat edits via the unified features endpoint and redirects to the row anchor', async () => {
    const { statusCode, headers } = await server.inject({
      method: 'POST',
      url: '/baseline-habitat-details',
      payload: {
        projectId,
        featureId: habitatId,
        broadHabitat: 'Grassland',
        habitatType: 'Modified grassland',
        condition: 'Good',
        crumb: crumb.token
      },
      headers: { cookie: crumb.cookie },
      auth: authedAuth
    })

    expect(statusCode).toBe(302)
    expect(headers.location).toBe(`/projects/${projectId}/area-baseline`)
    expect(vi.mocked(wreck.put)).toHaveBeenCalledWith(
      expect.stringContaining(`/projects/${projectId}/features/${habitatId}`),
      expect.objectContaining({
        payload: JSON.stringify({
          broadType: 'Grassland',
          habitatType: 'Modified grassland',
          condition: 'Good'
        })
      })
    )
  })

  test('Redirects to the Hedgerows tab when the backend reports a hedgerow edit', async () => {
    vi.mocked(wreck.put).mockResolvedValue({
      res: { statusCode: 200 },
      payload: {
        type: 'hedgerow',
        feature: {
          featureId: habitatId,
          ref: 'H1',
          type: 'Native hedgerow',
          condition: 'Good',
          status: 'Incomplete',
          units: 0
        }
      }
    })

    const { statusCode, headers } = await server.inject({
      method: 'POST',
      url: '/baseline-habitat-details',
      payload: {
        projectId,
        featureId: habitatId,
        habitatType: 'Native hedgerow',
        condition: 'Good',
        crumb: crumb.token
      },
      headers: { cookie: crumb.cookie },
      auth: authedAuth
    })

    expect(statusCode).toBe(302)
    expect(headers.location).toBe(`/projects/${projectId}/hedgerows-baseline`)
  })

  test('Redirects to the Watercourses tab when the backend reports a watercourse edit', async () => {
    vi.mocked(wreck.put).mockResolvedValue({
      res: { statusCode: 200 },
      payload: {
        type: 'watercourse',
        feature: {
          featureId: habitatId,
          ref: 'WC1',
          type: 'Ditch',
          condition: 'Good',
          status: 'Incomplete',
          units: 0
        }
      }
    })

    const { statusCode, headers } = await server.inject({
      method: 'POST',
      url: '/baseline-habitat-details',
      payload: {
        projectId,
        featureId: habitatId,
        habitatType: 'Ditch',
        condition: 'Good',
        crumb: crumb.token
      },
      headers: { cookie: crumb.cookie },
      auth: authedAuth
    })

    expect(statusCode).toBe(302)
    expect(headers.location).toBe(
      `/projects/${projectId}/watercourses-baseline-summary`
    )
  })

  test('Falls back to the area row anchor when the backend response has no type', async () => {
    vi.mocked(wreck.put).mockResolvedValue({
      res: { statusCode: 200 },
      payload: { feature: { ...mockHabitat, units: 7.5 } }
    })

    const { statusCode, headers } = await server.inject({
      method: 'POST',
      url: '/baseline-habitat-details',
      payload: {
        projectId,
        featureId: habitatId,
        broadHabitat: 'Grassland',
        habitatType: 'Lowland meadows',
        condition: 'Good',
        crumb: crumb.token
      },
      headers: { cookie: crumb.cookie },
      auth: authedAuth
    })

    expect(statusCode).toBe(302)
    expect(headers.location).toBe(`/projects/${projectId}/area-baseline`)
  })

  test('Sends nulls when dropdown values are empty (Incomplete habitat)', async () => {
    await server.inject({
      method: 'POST',
      url: '/baseline-habitat-details',
      payload: {
        projectId,
        featureId: habitatId,
        broadHabitat: '',
        habitatType: '',
        condition: '',
        crumb: crumb.token
      },
      headers: { cookie: crumb.cookie },
      auth: authedAuth
    })

    expect(vi.mocked(wreck.put)).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        payload: JSON.stringify({
          broadType: null,
          habitatType: null,
          condition: null
        })
      })
    )
  })

  test('Does not send watercourse encroachment fields on a hedgerow save (backend rejects unknown keys → 400 → 502 regression seen in BMD-502)', async () => {
    await server.inject({
      method: 'POST',
      url: '/baseline-habitat-details',
      payload: {
        projectId,
        featureId: habitatId,
        habitatType: 'Native hedgerow',
        condition: 'Good',
        crumb: crumb.token
      },
      headers: { cookie: crumb.cookie },
      auth: authedAuth
    })

    const [, putOpts] = vi.mocked(wreck.put).mock.calls[0]
    const sent = JSON.parse(putOpts.payload)
    expect(sent).not.toHaveProperty('watercourseEncroachment')
    expect(sent).not.toHaveProperty('riparianEncroachment')
  })

  test('Forwards watercourse encroachment fields to the backend', async () => {
    await server.inject({
      method: 'POST',
      url: '/baseline-habitat-details',
      payload: {
        projectId,
        featureId: habitatId,
        habitatType: 'Priority habitat',
        condition: 'Good',
        watercourseEncroachment: 'Minor',
        riparianEncroachment: 'Minor/Minor',
        crumb: crumb.token
      },
      headers: { cookie: crumb.cookie },
      auth: authedAuth
    })

    expect(vi.mocked(wreck.put)).toHaveBeenCalledWith(
      expect.stringContaining(`/projects/${projectId}/features/${habitatId}`),
      expect.objectContaining({
        payload: JSON.stringify({
          broadType: null,
          habitatType: 'Priority habitat',
          condition: 'Good',
          watercourseEncroachment: 'Minor',
          riparianEncroachment: 'Minor/Minor'
        })
      })
    )
  })

  test('Returns 502 when the backend save fails', async () => {
    vi.mocked(wreck.put).mockRejectedValue({
      isBoom: true,
      output: { statusCode: 500 },
      data: { payload: { error: 'boom' } }
    })

    const { statusCode } = await server.inject({
      method: 'POST',
      url: '/baseline-habitat-details',
      payload: {
        projectId,
        featureId: habitatId,
        broadHabitat: 'Grassland',
        habitatType: 'Modified grassland',
        condition: 'Good',
        crumb: crumb.token
      },
      headers: { cookie: crumb.cookie },
      auth: authedAuth
    })

    expect(statusCode).toBe(statusCodes.badGateway)
  })

  test('Returns 409 (not 5xx) when the backend reports a concurrent-edit conflict', async () => {
    vi.mocked(wreck.put).mockRejectedValue({
      isBoom: true,
      output: { statusCode: statusCodes.conflict },
      data: {
        payload: { message: 'Another edit for this project is in progress' }
      }
    })

    const { statusCode, result } = await server.inject({
      method: 'POST',
      url: '/baseline-habitat-details',
      payload: {
        projectId,
        featureId: habitatId,
        broadHabitat: 'Grassland',
        habitatType: 'Modified grassland',
        condition: 'Good',
        crumb: crumb.token
      },
      headers: { cookie: crumb.cookie },
      auth: authedAuth
    })

    expect(statusCode).toBe(statusCodes.conflict)
    expect(result).toContain('Another user is editing this')
  })

  test.each([
    [statusCodes.badRequest, statusCodes.badRequest],
    [statusCodes.notFound, statusCodes.notFound]
  ])(
    'Answers a backend %i with %i rather than reporting an upstream failure',
    async (backendStatus, expectedStatus) => {
      vi.mocked(wreck.put).mockRejectedValue({
        isBoom: true,
        output: { statusCode: backendStatus }
      })

      const { statusCode } = await server.inject({
        method: 'POST',
        url: '/baseline-habitat-details',
        payload: {
          projectId,
          featureId: habitatId,
          habitatRef: 'B-A1',
          broadHabitat: 'Grassland',
          habitatType: 'Modified grassland',
          condition: 'Good',
          crumb: crumb.token
        },
        headers: { cookie: crumb.cookie },
        auth: authedAuth
      })

      expect(statusCode).toBe(expectedStatus)
    }
  )

  test('Rejects POST with 403 when crumb is missing', async () => {
    const { statusCode } = await server.inject({
      method: 'POST',
      url: '/baseline-habitat-details',
      payload: {
        projectId,
        featureId: habitatId,
        broadHabitat: 'Grassland'
      },
      auth: authedAuth
    })

    expect(statusCode).toBe(403)
  })
})

describe('#baselineHabitatDetails - conditions proxy', () => {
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
    vi.mocked(wreck.get).mockImplementation((u) =>
      Promise.resolve(routeWreck(u))
    )
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  test('Forwards habitatType to the backend conditions endpoint', async () => {
    const { statusCode, result } = await server.inject({
      method: 'GET',
      url: '/api/reference/conditions?habitatType=Grassland%20-%20Modified%20grassland',
      auth: authedAuth
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toEqual(mockConditions)
    const lastCall = vi
      .mocked(wreck.get)
      .mock.calls.find(([u]) => u.includes('/reference/conditions'))
    expect(lastCall[0]).toContain(
      `habitatType=${encodeURIComponent('Grassland - Modified grassland')}`
    )
  })

  test('Rejects missing habitatType query param with 400', async () => {
    const { statusCode } = await server.inject({
      method: 'GET',
      url: '/api/reference/conditions',
      auth: authedAuth
    })

    expect(statusCode).toBe(statusCodes.badRequest)
  })

  test('Returns 502 when the backend conditions fetch returns an error status', async () => {
    vi.mocked(wreck.get).mockImplementation((u) => {
      if (u.includes('/reference/conditions')) {
        return Promise.resolve({
          res: { statusCode: 500 },
          payload: { error: 'upstream broken' }
        })
      }
      return Promise.resolve(routeWreck(u))
    })

    const { statusCode } = await server.inject({
      method: 'GET',
      url: '/api/reference/conditions?habitatType=Grassland%20-%20Modified%20grassland',
      auth: authedAuth
    })

    expect(statusCode).toBe(statusCodes.badGateway)
  })
})

describe('#baselineHabitatDetails - static reference cache', () => {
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
    vi.mocked(wreck.get).mockImplementation((u) =>
      Promise.resolve(routeWreck(u))
    )
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  test('Calls /reference/habitat-types-by-broad once across multiple page loads', async () => {
    await server.inject({ method: 'GET', url, auth: authedAuth })
    await server.inject({ method: 'GET', url, auth: authedAuth })
    await server.inject({ method: 'GET', url, auth: authedAuth })

    const calls = vi
      .mocked(wreck.get)
      .mock.calls.map(([u]) => u)
      .filter((u) => u.endsWith('/reference/habitat-types-by-broad'))
    expect(calls).toHaveLength(1)
  })

  test('Calls /reference/trading-rules once across multiple page loads', async () => {
    await server.inject({ method: 'GET', url, auth: authedAuth })
    await server.inject({ method: 'GET', url, auth: authedAuth })

    const calls = vi
      .mocked(wreck.get)
      .mock.calls.map(([u]) => u)
      .filter((u) => u.endsWith('/reference/trading-rules'))
    expect(calls).toHaveLength(1)
  })

  test('Re-fetches after the cache is reset', async () => {
    await server.inject({ method: 'GET', url, auth: authedAuth })
    _resetReferenceCache()
    await server.inject({ method: 'GET', url, auth: authedAuth })

    const calls = vi
      .mocked(wreck.get)
      .mock.calls.map(([u]) => u)
      .filter((u) => u.endsWith('/reference/habitat-types-by-broad'))
    expect(calls).toHaveLength(2)
  })

  test('Does not cache a rejected fetch — next request retries', async () => {
    let attempts = 0
    vi.mocked(wreck.get).mockImplementation((u) => {
      if (u.endsWith('/reference/habitat-types-by-broad')) {
        attempts += 1
        if (attempts === 1) {
          return Promise.reject(new Error('transient backend error'))
        }
      }
      return Promise.resolve(routeWreck(u))
    })

    const first = await server.inject({ method: 'GET', url, auth: authedAuth })
    expect(first.statusCode).toBe(statusCodes.internalServerError)

    const second = await server.inject({ method: 'GET', url, auth: authedAuth })
    expect(second.statusCode).toBe(statusCodes.ok)
    expect(attempts).toBe(2)
  })
})

describe('#baselineHabitatDetails - editable habitat reference (BMD-1061)', () => {
  let server
  let crumb

  const postRef = (payload) =>
    server.inject({
      method: 'POST',
      url: '/baseline-habitat-details',
      payload: {
        projectId,
        featureId: habitatId,
        broadHabitat: 'Grassland',
        habitatType: 'Modified grassland',
        condition: 'Good',
        crumb: crumb.token,
        ...payload
      },
      headers: { cookie: crumb.cookie },
      auth: authedAuth
    })

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  beforeEach(async () => {
    _resetReferenceCache()
    vi.mocked(wreck.get).mockImplementation((u) =>
      Promise.resolve(routeWreck(u))
    )
    vi.mocked(wreck.put).mockResolvedValue({
      res: { statusCode: 200 },
      payload: { type: 'habitat', feature: mockHabitat }
    })
    crumb = await primeCrumb(server)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe('on page load', () => {
    test('Renders a "Habitat reference" text input holding the saved reference', async () => {
      const { result } = await server.inject({
        method: 'GET',
        url,
        auth: authedAuth
      })
      expect(result).toMatch(
        /<label class="govuk-label govuk-label--s" for="habitatRef">\s*Habitat reference\s*<\/label>/
      )
      expect(result).toMatch(
        /<input class="govuk-input govuk-input--width-20" id="habitatRef" name="habitatRef" type="text" spellcheck="false" value="12" maxlength="99">/
      )
    })

    test('Lays out every field with its label above the data', async () => {
      const { result } = await server.inject({
        method: 'GET',
        url,
        auth: authedAuth
      })
      for (const label of [
        'Size (hectares)',
        'Distinctiveness',
        'Strategic significance',
        'Required action to meet trading rules'
      ]) {
        expect(result).toContain(
          `<h3 class="govuk-heading-s govuk-!-margin-bottom-1">${label}</h3>`
        )
      }
      for (const id of ['broadHabitat', 'habitatType', 'condition']) {
        expect(result).toMatch(
          new RegExp(`class="govuk-label govuk-label--s" for="${id}"`)
        )
      }
      // Only the units row keeps the label | value summary-list layout.
      expect(result.match(/govuk-summary-list__row/g)).toHaveLength(1)
    })

    test('Shows no error on a normal page load', async () => {
      const { result } = await server.inject({
        method: 'GET',
        url,
        auth: authedAuth
      })
      expect(result).not.toContain('govuk-error-summary')
      expect(result).not.toContain('govuk-input--error')
    })
  })

  describe('on Save with a valid reference', () => {
    test('Saves the trimmed reference with the other edits and redirects to the baseline page', async () => {
      const { statusCode, headers } = await postRef({ habitatRef: '  B-A1  ' })

      expect(statusCode).toBe(302)
      expect(headers.location).toBe(`/projects/${projectId}/area-baseline`)
      expect(vi.mocked(wreck.put)).toHaveBeenCalledWith(
        expect.stringContaining(`/projects/${projectId}/features/${habitatId}`),
        expect.objectContaining({
          payload: JSON.stringify({
            ref: 'B-A1',
            broadType: 'Grassland',
            habitatType: 'Modified grassland',
            condition: 'Good'
          })
        })
      )
    })

    test('Saves a reference of 99 characters, counted as characters once trimmed', async () => {
      const ref = '\u{1F33F}'.repeat(99)
      const { statusCode } = await postRef({ habitatRef: ` ${ref} ` })

      expect(statusCode).toBe(302)
      const [, { payload }] = vi.mocked(wreck.put).mock.calls[0]
      expect(JSON.parse(payload).ref).toBe(ref)
    })

    test('Leaves a reference another habitat may use for the backend to judge', async () => {
      // The frontend cannot see the other habitats; the backend refuses a
      // reference in use (HABITAT_REF_IN_USE), shown below.
      const { statusCode } = await postRef({ habitatRef: 'A2' })

      expect(statusCode).toBe(302)
      const [, { payload }] = vi.mocked(wreck.put).mock.calls[0]
      expect(JSON.parse(payload).ref).toBe('A2')
    })
  })

  describe('on Save with a reference another habitat already uses', () => {
    beforeEach(() => {
      vi.mocked(wreck.put).mockRejectedValue({
        isBoom: true,
        output: { statusCode: 422 },
        data: {
          res: { statusCode: 422 },
          payload: { code: 'HABITAT_REF_IN_USE' }
        }
      })
    })

    test('Shows the page again with the in-use error, keeping what was typed and chosen', async () => {
      const { statusCode, result } = await postRef({
        habitatRef: 'A2',
        habitatType: 'Bracken',
        condition: 'Poor'
      })

      expect(statusCode).toBe(statusCodes.badRequest)
      expect(result).toMatch(/<title[^>]*>\s*Error: Habitat 12/)
      expect(result).toContain(
        '<a href="#habitatRef">Another habitat already has this habitat reference.</a>'
      )
      expect(result).toContain(
        'Enter a habitat reference that no other habitat has.'
      )
      expect(result).toMatch(/id="habitatRef" name="habitatRef"[^>]*value="A2"/)
      expect(result).toMatch(/<option value="Bracken" selected>/)
      expect(result).toMatch(/<option value="Poor" selected>/)
    })
  })

  describe('on Save of a habitat holding a value saved before BMD-1175', () => {
    const storedValueRefusal = (fields) => ({
      isBoom: true,
      output: { statusCode: 422 },
      data: {
        res: { statusCode: 422 },
        payload: {
          statusCode: 422,
          error: 'Unprocessable Entity',
          message: `This habitat holds a value saved before the service checked text lengths and lists (${fields}). Upload the file again, with the value corrected, to update it.`,
          code: 'STORED_VALUE_NOT_ALLOWED'
        }
      }
    })

    test('Shows the page again with the refusal in the error summary, naming the fields, after a drop-down-only save', async () => {
      vi.mocked(wreck.put).mockRejectedValue(
        storedValueRefusal('ref, condition')
      )

      const { statusCode, result } = await postRef({ condition: 'Poor' })

      expect(statusCode).toBe(statusCodes.badRequest)
      expect(result).toMatch(/<title[^>]*>\s*Error: Habitat 12/)
      expect(result).toMatch(
        /govuk-error-summary__list">\s*<li>\s*This habitat holds a value saved before the service checked text lengths and lists, in its habitat reference and condition\. Upload the file again, with the value corrected, to update this habitat\.\s*<\/li>/
      )
      // No one field is to blame, so nothing is marked at a field.
      expect(result).not.toContain('<a href="#habitatRef">')
      expect(result).not.toContain('govuk-input--error')
      expect(result).toMatch(/<option value="Poor" selected>/)
    })

    test('Asks the user to shorten the reference at its field when the reference alone is refused', async () => {
      const refusal = storedValueRefusal('ref')
      refusal.data.payload.fields = ['ref']
      vi.mocked(wreck.put).mockRejectedValue(refusal)

      const { statusCode, result } = await postRef({ condition: 'Poor' })

      expect(statusCode).toBe(statusCodes.badRequest)
      expect(result).toContain(
        '<a href="#habitatRef">Enter a habitat reference of 99 characters or fewer.</a>'
      )
      expect(result).toContain('govuk-input--error')
      expect(result).not.toContain('Upload the file again')
    })

    test('Escapes a field path it does not know, showing it as it is', async () => {
      vi.mocked(wreck.put).mockRejectedValue(storedValueRefusal('<b>odd</b>'))

      const { statusCode, result } = await postRef({ condition: 'Poor' })

      expect(statusCode).toBe(statusCodes.badRequest)
      expect(result).toContain('in its &lt;b&gt;odd&lt;/b&gt;.')
      expect(result).not.toContain('<b>odd</b>')
    })
  })

  describe('when opened from a post-intervention details page', () => {
    const piHref = `/post-intervention-habitat-details?featureId=${postInterventionFeatureId}&projectId=${projectId}`
    const piHrefInHtml = piHref.replace('&', '&amp;')

    test('Carries the post-intervention page through the form', async () => {
      const { result } = await server.inject({
        method: 'GET',
        url,
        headers: { host: 'localhost', referer: `http://localhost${piHref}` },
        auth: authedAuth
      })

      expect(result).toContain(
        `<input type="hidden" name="returnUrl" value="${piHrefInHtml}">`
      )
    })

    test('Keeps Back and Cancel on the post-intervention page after a refused save', async () => {
      const { statusCode, result } = await postRef({
        habitatRef: ' ',
        returnUrl: piHref
      })

      expect(statusCode).toBe(statusCodes.badRequest)
      expect(result).toContain(
        `<a href="${piHrefInHtml}" class="govuk-back-link"`
      )
      expect(result).toContain(`href="${piHrefInHtml}">Cancel`)
      expect(result).toContain(
        `<input type="hidden" name="returnUrl" value="${piHrefInHtml}">`
      )
    })

    test.each([
      ['another site', `//example.com${piHref}`],
      ['an absolute URL', `https://example.com${piHref}`],
      ['another project', piHref.replace(projectId, habitatId)],
      ['another page', `/projects/${projectId}/somewhere`],
      [
        'a feature id that is not a UUID',
        `/post-intervention-habitat-details?featureId=x&projectId=${projectId}`
      ]
    ])('Ignores a return URL to %s', async (_label, returnUrl) => {
      const { result } = await postRef({ habitatRef: ' ', returnUrl })

      expect(result).toContain(
        `href="/projects/${projectId}/area-baseline">Cancel`
      )
      expect(result).toContain(
        '<input type="hidden" name="returnUrl" value="">'
      )
    })
  })

  describe('on Save for a habitat imported with a reference that would not pass today', () => {
    function withStoredRef(ref) {
      vi.mocked(wreck.get).mockImplementation((u) =>
        u.endsWith(`/projects/${projectId}/features/${habitatId}`)
          ? Promise.resolve({
              res: { statusCode: 200 },
              payload: { type: 'habitat', feature: { ...mockHabitat, ref } }
            })
          : Promise.resolve(routeWreck(u))
      )
    }

    test.each([
      ['characters that are not UTF-8', 'A\uFFFD1'],
      ['surrounding spaces', '  A1  '],
      ['more than 99 characters', 'x'.repeat(120)]
    ])(
      'Saves the dropdowns without checking or sending a reference holding %s that was left as it is',
      async (_label, storedRef) => {
        withStoredRef(storedRef)

        const { statusCode } = await postRef({
          habitatRef: storedRef,
          condition: 'Poor'
        })

        expect(statusCode).toBe(302)
        const [, { payload }] = vi.mocked(wreck.put).mock.calls[0]
        expect(JSON.parse(payload)).toEqual({
          broadType: 'Grassland',
          habitatType: 'Modified grassland',
          condition: 'Poor'
        })
      }
    )

    test.each([
      ['trailing', 'A1\n'],
      ['embedded', 'A\r\n1']
    ])(
      'Does not rename a habitat over a %s line break the browser drops from the input',
      async (_label, storedRef) => {
        withStoredRef(storedRef)

        const { statusCode } = await postRef({
          habitatRef: 'A1',
          condition: 'Poor'
        })

        expect(statusCode).toBe(302)
        const [, { payload }] = vi.mocked(wreck.put).mock.calls[0]
        expect(JSON.parse(payload)).not.toHaveProperty('ref')
      }
    )

    test('Checks a reference the user changed', async () => {
      withStoredRef('A\uFFFD1')

      const { statusCode } = await postRef({ habitatRef: 'B\uFFFD1' })

      expect(statusCode).toBe(statusCodes.badRequest)
      expect(vi.mocked(wreck.put)).not.toHaveBeenCalled()
    })

    test('Shows an over-long stored reference whole, for the user to shorten', async () => {
      withStoredRef('x'.repeat(120))

      const { result } = await server.inject({
        method: 'GET',
        url,
        auth: authedAuth
      })

      expect(result).toMatch(
        new RegExp(
          `id="habitatRef"[^>]*value="${'x'.repeat(120)}"[^>]*maxlength="99"`
        )
      )
    })

    test('Refuses a changed reference that is still over 99 characters, asking the user to shorten it', async () => {
      withStoredRef('x'.repeat(120))

      const { statusCode, result } = await postRef({
        habitatRef: 'y'.repeat(100)
      })

      expect(statusCode).toBe(statusCodes.badRequest)
      expect(vi.mocked(wreck.put)).not.toHaveBeenCalled()
      expect(result).toContain(
        '<a href="#habitatRef">Enter a habitat reference of 99 characters or fewer.</a>'
      )
      expect(result).toContain(
        'Enter a habitat reference of 99 characters or fewer.'
      )
      expect(result).toMatch(
        new RegExp(
          `id="habitatRef" name="habitatRef"[^>]*value="${'y'.repeat(100)}"`
        )
      )
    })
  })

  describe('for a habitat saved with values the reference data no longer offers', () => {
    const retiredHabitat = {
      ...mockHabitat,
      type: 'Retired grassland',
      condition: 'Fairly Poor'
    }

    beforeEach(() => {
      vi.mocked(wreck.get).mockImplementation((u) =>
        u.endsWith(`/projects/${projectId}/features/${habitatId}`)
          ? Promise.resolve({
              res: { statusCode: 200 },
              payload: { type: 'habitat', feature: retiredHabitat }
            })
          : Promise.resolve(routeWreck(u))
      )
    })

    test('Keeps them selected on the page and sends them back unchanged with a rename', async () => {
      const { result } = await server.inject({
        method: 'GET',
        url,
        auth: authedAuth
      })
      expect(result).toMatch(/<option value="Retired grassland" selected>/)
      expect(result).toMatch(/<option value="Fairly Poor" selected>/)

      // What the browser posts back from that page, with only the reference changed.
      await postRef({
        habitatRef: 'B-A1',
        broadHabitat: 'Grassland',
        habitatType: 'Retired grassland',
        condition: 'Fairly Poor'
      })

      const [, { payload }] = vi.mocked(wreck.put).mock.calls[0]
      expect(JSON.parse(payload)).toEqual({
        ref: 'B-A1',
        broadType: 'Grassland',
        habitatType: 'Retired grassland',
        condition: 'Fairly Poor'
      })
    })
  })

  describe('when the backend refuses the save', () => {
    test('Shows a refused reference at the field, keeping what was typed', async () => {
      vi.mocked(wreck.put).mockRejectedValue(Boom.badRequest('invalid ref'))

      const { statusCode, result } = await postRef({ habitatRef: 'B-A1' })

      expect(statusCode).toBe(statusCodes.badRequest)
      expect(result).toContain(
        '<a href="#habitatRef">You have entered an invalid habitat reference.</a>'
      )
      expect(result).toMatch(
        /id="habitatRef" name="habitatRef"[^>]*value="B-A1"/
      )
    })

    test('Answers a habitat type the backend refuses with the error page, not as a refused reference', async () => {
      const refused = Boom.badData('out of scope')
      refused.output.payload.code = 'HABITAT_DISTINCTIVENESS_NOT_IN_SCOPE'
      vi.mocked(wreck.put).mockRejectedValue(refused)

      const { statusCode, result } = await postRef({ habitatRef: 'B-A1' })

      expect(statusCode).toBe(422)
      expect(result).toContain('Bad Request')
      expect(result).not.toContain('invalid habitat reference')
      expect(result).not.toContain('govuk-error-summary')
    })

    test('Answers a 400 for a save that sent no reference with the error page', async () => {
      vi.mocked(wreck.put).mockRejectedValue(Boom.badRequest('invalid'))

      const { statusCode, result } = await postRef({ habitatRef: '12' })

      expect(statusCode).toBe(statusCodes.badRequest)
      expect(result).not.toContain('govuk-error-summary')
    })
  })

  describe('on Save for a habitat imported with no reference', () => {
    // Imported before the BMD-1058 import check: the stored ref is blank.
    function withStoredRef(ref) {
      vi.mocked(wreck.get).mockImplementation((u) =>
        u.endsWith(`/projects/${projectId}/features/${habitatId}`)
          ? Promise.resolve({
              res: { statusCode: 200 },
              payload: { type: 'habitat', feature: { ...mockHabitat, ref } }
            })
          : Promise.resolve(routeWreck(u))
      )
    }

    test.each([
      ['missing', undefined, ''],
      ['null', null, ''],
      ['blank', '', '  ']
    ])(
      'Saves the dropdowns without a reference when the stored one is %s and the field is left blank',
      async (_label, storedRef, habitatRef) => {
        withStoredRef(storedRef)

        const { statusCode, headers } = await postRef({ habitatRef })

        expect(statusCode).toBe(302)
        expect(headers.location).toBe(`/projects/${projectId}/area-baseline`)
        const [, { payload }] = vi.mocked(wreck.put).mock.calls[0]
        expect(JSON.parse(payload)).toEqual({
          broadType: 'Grassland',
          habitatType: 'Modified grassland',
          condition: 'Good'
        })
      }
    )

    test('Saves a reference the user types in', async () => {
      withStoredRef(null)

      await postRef({ habitatRef: 'A-NEW' })

      const [, { payload }] = vi.mocked(wreck.put).mock.calls[0]
      expect(JSON.parse(payload).ref).toBe('A-NEW')
    })

    test('Still refuses a reference that is not valid UTF-8', async () => {
      withStoredRef(null)

      const { statusCode } = await postRef({ habitatRef: 'A\uFFFD' })

      expect(statusCode).toBe(statusCodes.badRequest)
      expect(vi.mocked(wreck.put)).not.toHaveBeenCalled()
    })

    test('Names the page "Habitat" with no trailing space when the reference is blank', async () => {
      withStoredRef(null)

      const { result } = await server.inject({
        method: 'GET',
        url,
        auth: authedAuth
      })

      expect(result).toMatch(/<title[^>]*>\s*Habitat -/)
    })
  })

  describe('on Save with an invalid reference', () => {
    test.each([
      ['empty', ''],
      ['whitespace only', '   ']
    ])(
      'Shows the page again with an error and saves nothing when the reference is %s',
      async (_label, habitatRef) => {
        const { statusCode, result } = await postRef({ habitatRef })

        expect(statusCode).toBe(statusCodes.badRequest)
        expect(vi.mocked(wreck.put)).not.toHaveBeenCalled()
        expect(result).toMatch(/<title[^>]*>\s*Error: Habitat 12/)
        expect(result).toContain('There is a problem')
        expect(result).toContain('href="#habitatRef"')
        expect(result).toMatch(
          /<a href="#habitatRef">You have entered an invalid habitat reference.<\/a>/
        )
        expect(result).toMatch(
          /<p id="habitatRef-error" class="govuk-error-message">\s*<span class="govuk-visually-hidden">Error:<\/span> Enter a valid habitat reference.\s*<\/p>/
        )
        expect(result).toContain('govuk-input--error')
        // The heading keeps naming the habitat by its saved reference.
        expect(result).toContain('Habitat 12')
      }
    )

    test('Refuses a reference holding characters that are not valid UTF-8', async () => {
      const { statusCode, result } = await postRef({ habitatRef: 'B-A\uFFFD' })

      expect(statusCode).toBe(statusCodes.badRequest)
      expect(vi.mocked(wreck.put)).not.toHaveBeenCalled()
      expect(result).toContain('You have entered an invalid habitat reference.')
      expect(result).toContain('Enter a valid habitat reference.')
    })

    test('Keeps the unsaved dropdown choices and shows what the user typed', async () => {
      const { result } = await postRef({
        habitatRef: '  ',
        broadHabitat: 'Grassland',
        habitatType: 'Bracken',
        condition: 'Poor'
      })

      expect(result).toMatch(/<option value="Bracken" selected>/)
      expect(result).toMatch(/<option value="Poor" selected>/)
      expect(result).toMatch(
        /id="habitatRef" name="habitatRef"[^>]*value=" {2}"/
      )
    })

    test('Lists the conditions of the unsaved habitat type, not the saved one', async () => {
      // Only the submitted type has "Condition Assessment N/A".
      vi.mocked(wreck.get).mockImplementation((u) =>
        u.includes('/reference/conditions') &&
        u.includes(encodeURIComponent('Urban - Developed land; sealed surface'))
          ? Promise.resolve({
              res: { statusCode: 200 },
              payload: [{ condition: 'Condition Assessment N/A', score: 0 }]
            })
          : Promise.resolve(routeWreck(u))
      )

      const { result } = await postRef({
        habitatRef: '  ',
        broadHabitat: 'Urban',
        habitatType: 'Developed land; sealed surface',
        condition: 'Condition Assessment N/A'
      })

      expect(result).toMatch(/<option value="Urban" selected>/)
      expect(result).toMatch(
        /<option value="Developed land; sealed surface" selected>/
      )
      expect(result).toMatch(
        /<option value="Condition Assessment N\/A" selected>/
      )
      // The saved type's conditions are not offered.
      expect(result).not.toContain('<option value="Fairly Good"')
    })

    test('Rejects POST with 403 when crumb is missing', async () => {
      const { statusCode } = await server.inject({
        method: 'POST',
        url: '/baseline-habitat-details',
        payload: { projectId, featureId: habitatId, habitatRef: 'B-A1' },
        auth: authedAuth
      })
      expect(statusCode).toBe(statusCodes.forbidden)
    })
  })

  describe('supporting information (BMD-1112)', () => {
    const overLimit = 'a'.repeat(MAX_COMMENT_LENGTH + 1)

    test('Shows an empty supporting information box when none is stored', async () => {
      const { result } = await server.inject({
        method: 'GET',
        url,
        auth: authedAuth
      })
      expect(result).toMatch(
        /<label class="govuk-label govuk-label--m" for="comment">\s*Supporting information\s*<\/label>/
      )
      expect(result).toContain(
        'Add information to help the Local Planning Authority understand the baseline metric.'
      )
      expect(result).toMatch(
        /<textarea class="govuk-textarea govuk-!-margin-top-6" id="comment" name="comment" rows="5"[^>]*><\/textarea>/
      )
    })

    test('Fills the box from the saved comment, keeping line breaks', async () => {
      vi.mocked(wreck.get).mockImplementation((requestUrl) => {
        if (requestUrl.endsWith(`/features/${habitatId}`)) {
          return Promise.resolve({
            res: { statusCode: 200 },
            payload: {
              type: 'habitat',
              feature: { ...mockHabitat, comment: 'A note\nwith a break' }
            }
          })
        }
        return Promise.resolve(routeWreck(requestUrl))
      })
      const { result } = await server.inject({
        method: 'GET',
        url,
        auth: authedAuth
      })
      expect(result).toContain('>A note\nwith a break</textarea>')
    })

    test('Saves a trimmed comment and sends null for a whitespace-only one', async () => {
      const saved = await postRef({ comment: '  kept  note  ' })
      expect(saved.statusCode).toBe(302)
      const [, savedOptions] = vi.mocked(wreck.put).mock.calls[0]
      expect(JSON.parse(savedOptions.payload).comment).toBe('kept  note')

      const cleared = await postRef({ comment: ' \n\t ' })
      expect(cleared.statusCode).toBe(302)
      const [, clearedOptions] = vi.mocked(wreck.put).mock.calls[1]
      expect(JSON.parse(clearedOptions.payload).comment).toBeNull()
    })

    test('Re-renders a comment of 1000 characters without saving, keeping what was typed', async () => {
      const { statusCode, result } = await postRef({
        comment: overLimit,
        habitatType: 'Bracken'
      })

      expect(statusCode).toBe(statusCodes.badRequest)
      expect(vi.mocked(wreck.put)).not.toHaveBeenCalled()
      expect(result).toMatch(/<title[^>]*>\s*Error: Habitat 12/)
      expect(result).toContain(
        `<a href="#comment">${COMMENT_TOO_LONG_ERROR.summary}</a>`
      )
      expect(result).toContain(COMMENT_TOO_LONG_ERROR.inline)
      expect(result).toContain(`>${overLimit}</textarea>`)
      expect(result).toMatch(/<option value="Bracken" selected>/)
    })

    test('Shows a bad reference and a bad comment as two summary entries, reference first', async () => {
      const { statusCode, result } = await postRef({
        habitatRef: ' ',
        comment: `\uFFFD${overLimit}`
      })

      expect(statusCode).toBe(statusCodes.badRequest)
      expect(vi.mocked(wreck.put)).not.toHaveBeenCalled()
      const referenceAt = result.indexOf('href="#habitatRef"')
      const commentAt = result.indexOf('href="#comment"')
      expect(referenceAt).toBeGreaterThan(-1)
      expect(commentAt).toBeGreaterThan(referenceAt)
      expect(result).toContain(COMMENT_INVALID_CHARACTERS_ERROR.summary)
      expect(result).toContain(COMMENT_TOO_LONG_ERROR.summary)
      expect(result).toContain(
        `<span class="govuk-visually-hidden">Error:</span> ${COMMENT_INVALID_CHARACTERS_ERROR.inline}<br>${COMMENT_TOO_LONG_ERROR.inline}`
      )
    })

    // The only route-level test of this rule elsewhere pairs it with a comment
    // that is also too long, so this pins what one failed rule alone looks
    // like: one summary entry, one inline message, and no length error.
    test('Refuses a comment holding an invalid character, with one summary entry', async () => {
      const { statusCode, result } = await postRef({ comment: 'note \uFFFD' })

      expect(statusCode).toBe(statusCodes.badRequest)
      expect(vi.mocked(wreck.put)).not.toHaveBeenCalled()
      expect(result).toContain(
        `<a href="#comment">${COMMENT_INVALID_CHARACTERS_ERROR.summary}</a>`
      )
      expect(result).toContain(
        `<span class="govuk-visually-hidden">Error:</span> ${COMMENT_INVALID_CHARACTERS_ERROR.inline}`
      )
      expect(result).not.toContain(COMMENT_TOO_LONG_ERROR.summary)
      expect(result).not.toContain(COMMENT_TOO_LONG_ERROR.inline)
      expect(result).not.toContain('href="#habitatRef"')
      expect(result).toContain('>note \uFFFD</textarea>')
    })

    // AC4: the save overwrites whatever the habitat already held, whether that
    // came from the upload or an earlier save, and a box left blank removes it.
    test('Overwrites a previously saved comment, and removes it when left blank', async () => {
      vi.mocked(wreck.get).mockImplementation((requestUrl) => {
        if (requestUrl.endsWith(`/features/${habitatId}`)) {
          return Promise.resolve({
            res: { statusCode: 200 },
            payload: {
              type: 'habitat',
              feature: { ...mockHabitat, comment: 'The imported note' }
            }
          })
        }
        return Promise.resolve(routeWreck(requestUrl))
      })

      const replaced = await postRef({ comment: 'A replacement note' })
      expect(replaced.statusCode).toBe(302)
      const [, replacedOptions] = vi.mocked(wreck.put).mock.calls[0]
      expect(JSON.parse(replacedOptions.payload).comment).toBe(
        'A replacement note'
      )
      expect(replacedOptions.payload).not.toContain('The imported note')

      const removed = await postRef({ comment: '   ' })
      expect(removed.statusCode).toBe(302)
      const [, removedOptions] = vi.mocked(wreck.put).mock.calls[1]
      expect(JSON.parse(removedOptions.payload).comment).toBeNull()
    })

    // A browser newline-normalises a textarea's value to CRLF on submission,
    // so a saved comment's line break must not grow a character each time.
    test('Saves a submitted CRLF line break as LF', async () => {
      const saved = await postRef({ comment: 'one\r\ntwo\r\n\r\nthree' })

      expect(saved.statusCode).toBe(302)
      const [, options] = vi.mocked(wreck.put).mock.calls[0]
      expect(JSON.parse(options.payload).comment).toBe('one\ntwo\n\nthree')
    })

    test('Saves a comment of 999 characters whose line break was sent as CRLF', async () => {
      const saved = await postRef({
        comment: `${'a'.repeat(MAX_COMMENT_LENGTH - 2)}\r\na`
      })

      expect(saved.statusCode).toBe(302)
      const [, options] = vi.mocked(wreck.put).mock.calls[0]
      expect(Array.from(JSON.parse(options.payload).comment)).toHaveLength(
        MAX_COMMENT_LENGTH
      )
    })
  })
})

describe('#baselineHabitatDetails - refused reference on hedgerow and watercourse pages (BMD-1061)', () => {
  let server
  let crumb

  const hedgerowId = 'bb0e8400-e29b-41d4-a716-446655440012'
  const watercourseId = 'cc0e8400-e29b-41d4-a716-446655440013'

  const mockHedgerow = {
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
  const mockWatercourse = {
    featureId: watercourseId,
    ref: 'W1',
    type: 'Ditches',
    distinctiveness: 'Medium',
    distinctivenessScore: 4,
    condition: 'Good',
    watercourseEncroachment: 'No Encroachment',
    riparianEncroachment: 'No Encroachment',
    sizeMetres: 500,
    units: 2,
    comment: 'River note'
  }
  const payloads = [
    [
      `/projects/${projectId}/features/${hedgerowId}`,
      { type: 'hedgerow', feature: mockHedgerow }
    ],
    [
      `/projects/${projectId}/features/${watercourseId}`,
      { type: 'watercourse', feature: mockWatercourse }
    ],
    [`/projects/${projectId}`, mockProject],
    [
      '/reference/hedgerow-types',
      [
        {
          name: 'Native hedgerow',
          distinctiveness: 'Low',
          distinctivenessScore: 2
        },
        {
          name: 'Native hedgerow with trees',
          distinctiveness: 'Medium',
          distinctivenessScore: 4
        }
      ]
    ],
    [
      '/reference/watercourse-types',
      [
        { name: 'Ditches', distinctiveness: 'Medium', distinctivenessScore: 4 },
        { name: 'Canals', distinctiveness: 'Medium', distinctivenessScore: 4 }
      ]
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

  function routeLinearWreck(u) {
    if (u.includes('/reference/conditions')) {
      return { res: { statusCode: 200 }, payload: mockConditions }
    }
    if (u.includes('/reference/trading-rules')) {
      return { res: { statusCode: 200 }, payload: mockTradingRules }
    }
    const match = payloads.find(([suffix]) => u.endsWith(suffix))
    return match
      ? { res: { statusCode: 200 }, payload: match[1] }
      : { res: { statusCode: 404 }, payload: null }
  }

  const post = (featureId, fields) =>
    server.inject({
      method: 'POST',
      url: '/baseline-habitat-details',
      payload: { projectId, featureId, crumb: crumb.token, ...fields },
      headers: { cookie: crumb.cookie },
      auth: authedAuth
    })

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  beforeEach(async () => {
    _resetReferenceCache()
    vi.mocked(wreck.get).mockImplementation((u) =>
      Promise.resolve(routeLinearWreck(u))
    )
    crumb = await primeCrumb(server)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  test('Keeps the unsaved watercourse type and encroachment choices', async () => {
    const { statusCode, result } = await post(watercourseId, {
      habitatRef: '',
      habitatType: 'Canals',
      condition: 'Poor',
      watercourseEncroachment: 'Major',
      riparianEncroachment: 'Minor/Minor'
    })

    expect(statusCode).toBe(statusCodes.badRequest)
    expect(vi.mocked(wreck.put)).not.toHaveBeenCalled()
    expect(result).toContain('Watercourse W1')
    expect(result).toContain('Enter a valid habitat reference.')
    expect(result).toMatch(/<option value="Canals" selected>/)
    expect(result).toMatch(/<option value="Major" selected>/)
    expect(result).toMatch(/<option value="Minor\/Minor" selected>/)
  })

  test('Keeps the stored encroachment when the form does not send it', async () => {
    const { result } = await post(watercourseId, {
      habitatRef: ' ',
      habitatType: 'Ditches',
      condition: 'Good'
    })

    expect(result).toMatch(
      /id="watercourseEncroachment"[\s\S]*?<option value="No Encroachment" selected>/
    )
  })

  test('Keeps an encroachment the user cleared', async () => {
    const { result } = await post(watercourseId, {
      habitatRef: '',
      habitatType: 'Ditches',
      condition: 'Good',
      watercourseEncroachment: '',
      riparianEncroachment: 'Minor/Minor'
    })

    expect(result).toMatch(
      /<option value="" selected>Choose watercourse encroachment<\/option>/
    )
  })

  test('Shows the distinctiveness of the unsaved hedgerow type', async () => {
    const { statusCode, result } = await post(hedgerowId, {
      habitatRef: '',
      habitatType: 'Native hedgerow with trees',
      condition: 'Good'
    })

    expect(statusCode).toBe(statusCodes.badRequest)
    expect(result).toContain('Hedgerow H1')
    expect(result).toMatch(
      /<option value="Native hedgerow with trees" selected>/
    )
    expect(result).toContain(
      '<span id="distinctivenessDisplay">Medium (4)</span>'
    )
    expect(result).not.toContain('id="broadHabitat"')
  })

  test('Shows no distinctiveness for a habitat type the reference data does not hold', async () => {
    const { result } = await post(hedgerowId, {
      habitatRef: '',
      habitatType: '',
      condition: ''
    })

    expect(result).toContain('<span id="distinctivenessDisplay"></span>')
  })

  test('Shows the saved comment on a hedgerow and a watercourse', async () => {
    const hedgerow = await server.inject({
      method: 'GET',
      url: `/baseline-habitat-details?featureId=${hedgerowId}&projectId=${projectId}`,
      auth: authedAuth
    })
    const watercourse = await server.inject({
      method: 'GET',
      url: `/baseline-habitat-details?featureId=${watercourseId}&projectId=${projectId}`,
      auth: authedAuth
    })

    expect(hedgerow.result).toContain('>Hedge note</textarea>')
    expect(watercourse.result).toContain('>River note</textarea>')
  })

  test('Saves a trimmed hedgerow comment', async () => {
    vi.mocked(wreck.put).mockResolvedValue({
      res: { statusCode: 200 },
      payload: { type: 'hedgerow', feature: mockHedgerow }
    })
    const { statusCode, headers } = await post(hedgerowId, {
      habitatType: 'Native hedgerow',
      condition: 'Good',
      comment: '  hedge note  '
    })

    expect(statusCode).toBe(302)
    expect(headers.location).toBe(`/projects/${projectId}/hedgerows-baseline`)
    const [, options] = vi.mocked(wreck.put).mock.calls[0]
    expect(JSON.parse(options.payload).comment).toBe('hedge note')
  })

  test('Shows a watercourse comment error beside a bad reference and keeps the typed text', async () => {
    const typed = 'w'.repeat(MAX_COMMENT_LENGTH + 1)
    const { statusCode, result } = await post(watercourseId, {
      habitatRef: ' ',
      habitatType: 'Canals',
      condition: 'Poor',
      watercourseEncroachment: 'Major',
      riparianEncroachment: 'Minor/Minor',
      comment: typed
    })

    expect(statusCode).toBe(statusCodes.badRequest)
    expect(vi.mocked(wreck.put)).not.toHaveBeenCalled()
    expect(result.indexOf('href="#habitatRef"')).toBeGreaterThan(-1)
    expect(result.indexOf('href="#habitatRef"')).toBeLessThan(
      result.indexOf('href="#comment"')
    )
    expect(result).toContain(`>${typed}</textarea>`)
    expect(result).toMatch(/<option value="Canals" selected>/)
  })
})

describe('#baselineHabitatDetails - individual tree (BMD-1172)', () => {
  const treeId = 'aa0e8400-e29b-41d4-a716-446655440003'
  const treeUrl = `/baseline-habitat-details?featureId=${treeId}&projectId=${projectId}`
  const mockTree = {
    featureId: treeId,
    ref: 'T1',
    type: 'Urban tree',
    broadType: 'Individual trees',
    treeSize: 'Medium',
    count: 2,
    distinctiveness: 'Medium',
    distinctivenessScore: 4,
    condition: 'Good',
    sizeSquareMetres: 326,
    units: 0.3912
  }
  const typesWithTrees = {
    ...mockHabitatTypesByBroad,
    'Individual trees': [
      {
        name: 'Rural tree',
        distinctiveness: 'Medium',
        distinctivenessScore: 4
      },
      { name: 'Urban tree', distinctiveness: 'Medium', distinctivenessScore: 4 }
    ]
  }

  let server
  let crumb

  function serveTree(tree) {
    vi.mocked(wreck.get).mockImplementation((u) => {
      if (u.endsWith(`/projects/${projectId}/features/${treeId}`)) {
        return Promise.resolve({
          res: { statusCode: 200 },
          payload: { type: 'tree', feature: tree }
        })
      }
      if (u.endsWith('/reference/habitat-types-by-broad')) {
        return Promise.resolve({
          res: { statusCode: 200 },
          payload: typesWithTrees
        })
      }
      return Promise.resolve(routeWreck(u))
    })
  }

  async function renderTree(tree = mockTree) {
    serveTree(tree)
    const { result, statusCode } = await server.inject({
      method: 'GET',
      url: treeUrl,
      auth: authedAuth
    })
    expect(statusCode).toBe(statusCodes.ok)
    return load(result)
  }

  const optionValues = ($, name) =>
    $(`select[name="${name}"] option`)
      .map((_, option) => $(option).attr('value'))
      .get()

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  beforeEach(async () => {
    _resetReferenceCache()
    crumb = await primeCrumb(server)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  test('shows the broad habitat as Individual trees, not as a choice, and sends it with the form', async () => {
    const $ = await renderTree()

    expect($('select[name="broadHabitat"]')).toHaveLength(0)
    expect($('#broadHabitat').attr('type')).toBe('hidden')
    expect($('#broadHabitat').attr('name')).toBe('broadHabitat')
    expect($('#broadHabitat').val()).toBe('Individual trees')
    const broadField = $('.app-stacked-fields__item').filter(
      (_, el) => $(el).children('h3').text().trim() === 'Broad habitat'
    )
    expect(broadField.children('p').text().trim()).toBe('Individual trees')
  })

  test('offers only Urban tree and Rural tree as the habitat type, with the saved one selected', async () => {
    const $ = await renderTree()

    expect(optionValues($, 'habitatType')).toEqual(['Rural tree', 'Urban tree'])
    expect($('select[name="habitatType"] option[selected]').val()).toBe(
      'Urban tree'
    )
  })

  // The backend accepts a save that keeps a stored type as it is, so a value
  // the reference data does not hold stays selected and is sent back
  // unchanged, with no blank choice to clear it.
  test('keeps a stored tree type the reference data does not hold, with no blank choice', async () => {
    const $ = await renderTree({ ...mockTree, type: 'urban tree' })

    expect(optionValues($, 'habitatType')).toEqual([
      'Rural tree',
      'Urban tree',
      'urban tree'
    ])
    expect($('select[name="habitatType"] option[selected]').val()).toBe(
      'urban tree'
    )
  })

  test('offers a blank habitat type to a tree imported without one', async () => {
    const $ = await renderTree({
      ...mockTree,
      type: null,
      units: null,
      status: 'Incomplete'
    })

    expect(optionValues($, 'habitatType')).toEqual([
      '',
      'Rural tree',
      'Urban tree'
    ])
    expect($('select[name="habitatType"] option[selected]').val()).toBe('')
  })

  test('saves a change from Urban tree to Rural tree as an Individual trees habitat type', async () => {
    serveTree(mockTree)
    vi.mocked(wreck.put).mockResolvedValue({
      res: { statusCode: 200 },
      payload: { type: 'tree', feature: { ...mockTree, type: 'Rural tree' } }
    })

    const { statusCode, headers } = await server.inject({
      method: 'POST',
      url: '/baseline-habitat-details',
      payload: {
        projectId,
        featureId: treeId,
        broadHabitat: 'Individual trees',
        habitatType: 'Rural tree',
        condition: 'Good',
        crumb: crumb.token
      },
      headers: { cookie: crumb.cookie },
      auth: authedAuth
    })

    expect(statusCode).toBe(302)
    expect(headers.location).toBe(`/projects/${projectId}/area-baseline`)
    const [putUrl, { payload }] = vi.mocked(wreck.put).mock.calls[0]
    expect(putUrl).toContain(`/projects/${projectId}/features/${treeId}`)
    expect(JSON.parse(payload)).toEqual({
      broadType: 'Individual trees',
      habitatType: 'Rural tree',
      condition: 'Good'
    })
  })

  // A BNG Service template tree's size class can be edited; a legacy tree's,
  // whose point can stand for several trees, cannot.
  function serveTemplateTree(tree) {
    serveTree(tree)
    const served = vi.mocked(wreck.get).getMockImplementation()
    vi.mocked(wreck.get).mockImplementation((u) =>
      u.endsWith(`/projects/${projectId}`)
        ? Promise.resolve({
            res: { statusCode: 200 },
            payload: {
              project: {
                name: 'Test Project',
                baseline: { template: { name: 'bng-service' } }
              }
            }
          })
        : served(u)
    )
  }

  async function renderTemplateTree(tree = mockTree) {
    serveTemplateTree(tree)
    const { result, statusCode } = await server.inject({
      method: 'GET',
      url: treeUrl,
      auth: authedAuth
    })
    expect(statusCode).toBe(statusCodes.ok)
    return load(result)
  }

  const postTreeSize = (treeSize) =>
    server.inject({
      method: 'POST',
      url: '/baseline-habitat-details',
      payload: {
        projectId,
        featureId: treeId,
        broadHabitat: 'Individual trees',
        habitatType: 'Urban tree',
        condition: 'Good',
        treeSize,
        crumb: crumb.token
      },
      headers: { cookie: crumb.cookie },
      auth: authedAuth
    })

  const stackedValue = ($, label) =>
    $('.app-stacked-fields__item')
      .filter((_, el) => $(el).children('h3').text().trim() === label)
      .children('p')
      .text()
      .trim()
  const unitsValue = ($) =>
    $('.app-units-delivered .govuk-summary-list__value').text().trim()
  const stackedLabels = ($) =>
    $('.app-stacked-fields__item')
      .map((_, el) =>
        $(el).children('h3, .govuk-label, label').first().text().trim()
      )
      .get()

  // BMD-1117 AC1: the blank choice, then each size class with its area per
  // tree in brackets, the saved one chosen.
  test('offers a BNG Service template tree a blank choice and the Metric’s size classes with their areas, with its own chosen', async () => {
    const $ = await renderTemplateTree()

    expect(optionValues($, 'treeSize')).toEqual([
      '',
      'Small',
      'Medium',
      'Large',
      'Very large'
    ])
    expect(
      $('select[name="treeSize"] option')
        .map((_, option) => $(option).text().trim())
        .get()
    ).toEqual([
      'Choose tree size',
      'Small (0.0041)',
      'Medium (0.0163)',
      'Large (0.0366)',
      'Very large (0.0765)'
    ])
    expect($('select[name="treeSize"] option[selected]').val()).toBe('Medium')
    expect($('label[for="treeSize"]').text().trim()).toBe('Tree size')
    expect(stackedValue($, 'Size (hectares)')).toBe('0.0326ha')
    expect(unitsValue($)).toBe('0.39')
  })

  test('shows the tree size between the habitat reference and the size, and no number of trees', async () => {
    const $ = await renderTemplateTree()

    const labels = stackedLabels($)
    expect(labels.indexOf('Tree size')).toBeGreaterThan(-1)
    expect(labels.indexOf('Tree size')).toBe(
      labels.indexOf('Size (hectares)') - 1
    )
    expect(labels).not.toContain('Number of trees')
  })

  test('chooses a stored size class whatever its case', async () => {
    const $ = await renderTemplateTree({ ...mockTree, treeSize: 'very large' })

    expect($('select[name="treeSize"] option[selected]').val()).toBe(
      'Very large'
    )
  })

  // BMD-1117 AC2.
  test('chooses the blank size class for a tree saved without one, with no data for its size and units', async () => {
    const $ = await renderTemplateTree({
      ...mockTree,
      treeSize: null,
      units: null,
      status: 'Incomplete'
    })

    expect(optionValues($, 'treeSize')[0]).toBe('')
    expect($('select[name="treeSize"] option[selected]')).toHaveLength(0)
    expect($('select[name="treeSize"]').val()).toBe('')
    expect(stackedValue($, 'Size (hectares)')).toBe('No data')
    expect(unitsValue($)).toBe('No data')
    expect(
      $('button').filter((_, b) => $(b).text().trim() === 'Save')
    ).toHaveLength(1)
  })

  test('shows a legacy tree’s size class, not as a choice', async () => {
    const $ = await renderTree()

    expect($('select[name="treeSize"]')).toHaveLength(0)
    const sizeField = $('.app-stacked-fields__item').filter(
      (_, el) => $(el).children('h3').text().trim() === 'Tree size'
    )
    expect(sizeField.children('p').text().trim()).toBe('Medium')
  })

  test('shows no data for a legacy tree saved without a size class', async () => {
    const $ = await renderTree({
      ...mockTree,
      treeSize: null,
      sizeSquareMetres: null,
      units: null
    })

    expect(stackedValue($, 'Tree size')).toBe('No data')
    expect(stackedValue($, 'Size (hectares)')).toBe('No data')
    expect(unitsValue($)).toBe('No data')
  })

  test('saves a new size class with the tree’s other choices', async () => {
    serveTemplateTree(mockTree)
    vi.mocked(wreck.put).mockResolvedValue({
      res: { statusCode: 200 },
      payload: { type: 'tree', feature: { ...mockTree, treeSize: 'Large' } }
    })

    const { statusCode, headers } = await postTreeSize('Large')

    expect(statusCode).toBe(302)
    expect(headers.location).toBe(`/projects/${projectId}/area-baseline`)
    const [, { payload }] = vi.mocked(wreck.put).mock.calls[0]
    expect(JSON.parse(payload)).toEqual({
      broadType: 'Individual trees',
      habitatType: 'Urban tree',
      condition: 'Good',
      treeSize: 'Large'
    })
  })

  // BMD-1117 AC4 Scenario B: the backend saves the tree Incomplete with no
  // units, keeping its area.
  test('saves a blank size class as none, clearing the stored one', async () => {
    serveTemplateTree(mockTree)
    vi.mocked(wreck.put).mockResolvedValue({
      res: { statusCode: 200 },
      payload: { type: 'tree', feature: { ...mockTree, treeSize: null } }
    })

    const { statusCode, headers } = await postTreeSize('')

    expect(statusCode).toBe(302)
    expect(headers.location).toBe(`/projects/${projectId}/area-baseline`)
    const [, { payload }] = vi.mocked(wreck.put).mock.calls[0]
    expect(JSON.parse(payload)).toEqual({
      broadType: 'Individual trees',
      habitatType: 'Urban tree',
      condition: 'Good',
      treeSize: null
    })
  })

  // A stored size class not in the Metric's list shows as the blank choice:
  // a save that leaves it there must not clear it.
  test('keeps a stored size class not in the list when the blank choice is saved', async () => {
    serveTemplateTree({ ...mockTree, treeSize: 'N/A' })
    vi.mocked(wreck.put).mockResolvedValue({
      res: { statusCode: 200 },
      payload: { type: 'tree', feature: { ...mockTree, treeSize: 'N/A' } }
    })

    const { statusCode } = await postTreeSize('')

    expect(statusCode).toBe(302)
    const [, { payload }] = vi.mocked(wreck.put).mock.calls[0]
    expect(JSON.parse(payload)).not.toHaveProperty('treeSize')
  })

  test('sends no size class for a tree whose form has none', async () => {
    serveTree(mockTree)
    vi.mocked(wreck.put).mockResolvedValue({
      res: { statusCode: 200 },
      payload: { type: 'tree', feature: mockTree }
    })

    await server.inject({
      method: 'POST',
      url: '/baseline-habitat-details',
      payload: {
        projectId,
        featureId: treeId,
        broadHabitat: 'Individual trees',
        habitatType: 'Urban tree',
        condition: 'Good',
        crumb: crumb.token
      },
      headers: { cookie: crumb.cookie },
      auth: authedAuth
    })

    const [, { payload }] = vi.mocked(wreck.put).mock.calls[0]
    expect(JSON.parse(payload)).not.toHaveProperty('treeSize')
  })

  // BMD-1117 AC3: size and units change only on save, so a page shown again
  // keeps showing the saved ones whatever size class is chosen.
  test('keeps the saved size and units when a refused save with a blank size class shows the page again', async () => {
    serveTemplateTree(mockTree)

    const { statusCode, result } = await server.inject({
      method: 'POST',
      url: '/baseline-habitat-details',
      payload: {
        projectId,
        featureId: treeId,
        broadHabitat: 'Individual trees',
        habitatType: 'Urban tree',
        condition: 'Good',
        treeSize: '',
        comment: 'x'.repeat(1000),
        crumb: crumb.token
      },
      headers: { cookie: crumb.cookie },
      auth: authedAuth
    })

    expect(statusCode).toBe(statusCodes.badRequest)
    const $ = load(result)
    expect($('select[name="treeSize"]').val()).toBe('')
    expect(stackedValue($, 'Size (hectares)')).toBe('0.0326ha')
    expect(unitsValue($)).toBe('0.39')
  })

  test('keeps the size class chosen when a refused save shows the page again', async () => {
    serveTemplateTree(mockTree)

    const { statusCode, result } = await server.inject({
      method: 'POST',
      url: '/baseline-habitat-details',
      payload: {
        projectId,
        featureId: treeId,
        broadHabitat: 'Individual trees',
        habitatType: 'Urban tree',
        condition: 'Good',
        treeSize: 'Very large',
        comment: 'x'.repeat(1000),
        crumb: crumb.token
      },
      headers: { cookie: crumb.cookie },
      auth: authedAuth
    })

    expect(statusCode).toBe(statusCodes.badRequest)
    expect(wreck.put).not.toHaveBeenCalled()
    const $ = load(result)
    expect($('select[name="treeSize"] option[selected]').val()).toBe(
      'Very large'
    )
  })

  test('refuses a size class the Metric does not have without saving', async () => {
    serveTemplateTree(mockTree)

    const { statusCode } = await postTreeSize('Huge')

    expect(statusCode).toBe(statusCodes.badRequest)
    expect(wreck.put).not.toHaveBeenCalled()
  })
})

// An individual tree is an area habitat on this page, and takes supporting
// information like one (BMD-1112). Covered separately from the area habitat
// tests above because a tree reaches the box through treeStrategy, and
// because its size class and number of trees must survive a save untouched.
describe('#baselineHabitatDetails - supporting information on a tree (BMD-1112)', () => {
  let server
  let crumb

  const treeId = 'aa0e8400-e29b-41d4-a716-4466554400aa'
  const mockTree = {
    featureId: treeId,
    ref: 'T1',
    type: 'Urban tree',
    broadType: 'Individual trees',
    distinctiveness: 'Medium',
    distinctivenessScore: 4,
    condition: 'Good',
    treeSize: 'Small',
    count: 3,
    sizeSquareMetres: 100,
    units: 1,
    comment: 'Imported tree note'
  }

  function routeTreeWreck(suffix) {
    if (suffix.endsWith(`/projects/${projectId}/features/${treeId}`)) {
      return {
        res: { statusCode: 200 },
        payload: { type: 'tree', feature: mockTree }
      }
    }
    if (suffix.endsWith('/reference/habitat-types-by-broad')) {
      return {
        res: { statusCode: 200 },
        payload: {
          'Individual trees': [
            {
              name: 'Urban tree',
              distinctiveness: 'Medium',
              distinctivenessScore: 4
            }
          ]
        }
      }
    }
    return routeWreck(suffix)
  }

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  beforeEach(async () => {
    _resetReferenceCache()
    vi.mocked(wreck.get).mockImplementation((u) =>
      Promise.resolve(routeTreeWreck(u))
    )
    vi.mocked(wreck.put).mockResolvedValue({
      res: { statusCode: 200 },
      payload: { type: 'tree', feature: mockTree }
    })
    crumb = await primeCrumb(server)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  test("Shows the box filled from the tree's stored comment", async () => {
    const { statusCode, result } = await server.inject({
      method: 'GET',
      url: `/baseline-habitat-details?featureId=${treeId}&projectId=${projectId}`,
      auth: authedAuth
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toMatch(
      /<label class="govuk-label govuk-label--m" for="comment">\s*Supporting information\s*<\/label>/
    )
    expect(result).toContain('>Imported tree note</textarea>')
    // The rest of the tree's page is unchanged by this story.
    expect(result).toContain('Number of trees')
  })

  // A legacy tree point can stand for several trees, and its area is that
  // many times its size class's, so the page says how many (BMD-1172).
  test('Shows a legacy tree whose Count is 3 its number of trees', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: `/baseline-habitat-details?featureId=${treeId}&projectId=${projectId}`,
      auth: authedAuth
    })

    expect(result).toContain('Tree size')
    expect(result).toMatch(/Number of trees[\s\S]*?>\s*3\s*</)
  })

  // A BNG Service template tree has no Count: each point is one tree, so the
  // page shows no number of trees, whatever the feature carries.
  test('Shows a BNG Service template tree no number of trees', async () => {
    vi.mocked(wreck.get).mockImplementation((u) =>
      Promise.resolve(
        u.endsWith(`/projects/${projectId}`)
          ? {
              res: { statusCode: 200 },
              payload: {
                project: {
                  name: 'Test Project',
                  baseline: { template: { name: 'bng-service' } }
                }
              }
            }
          : routeTreeWreck(u)
      )
    )

    const { statusCode, result } = await server.inject({
      method: 'GET',
      url: `/baseline-habitat-details?featureId=${treeId}&projectId=${projectId}`,
      auth: authedAuth
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('Tree size')
    expect(result).not.toContain('Number of trees')
  })

  const postTree = (payload) =>
    server.inject({
      method: 'POST',
      url: '/baseline-habitat-details',
      payload: {
        projectId,
        featureId: treeId,
        broadHabitat: 'Individual trees',
        habitatType: 'Urban tree',
        condition: 'Good',
        crumb: crumb.token,
        ...payload
      },
      headers: { cookie: crumb.cookie },
      auth: authedAuth
    })

  test('Saves a trimmed comment on a tree, overwriting the imported one', async () => {
    const { statusCode } = await postTree({ comment: '  A tree  note  ' })

    expect(statusCode).toBe(302)
    const [, options] = vi.mocked(wreck.put).mock.calls[0]
    expect(JSON.parse(options.payload).comment).toBe('A tree  note')
  })

  test('Sends null for a tree comment cleared to whitespace', async () => {
    const { statusCode } = await postTree({ comment: ' \n\t ' })

    expect(statusCode).toBe(302)
    const [, options] = vi.mocked(wreck.put).mock.calls[0]
    expect(JSON.parse(options.payload).comment).toBeNull()
  })

  // The rules are the comment's own, not the page's, so a tree is refused the
  // same way an area habitat is.
  test('Refuses a tree comment of 1000 characters, keeping what was typed', async () => {
    const overLimit = 'a'.repeat(MAX_COMMENT_LENGTH + 1)
    const { statusCode, result } = await postTree({ comment: overLimit })

    expect(statusCode).toBe(statusCodes.badRequest)
    expect(vi.mocked(wreck.put)).not.toHaveBeenCalled()
    expect(result).toContain(
      `<a href="#comment">${COMMENT_TOO_LONG_ERROR.summary}</a>`
    )
    expect(result).toContain(`>${overLimit}</textarea>`)
  })

  // A tree pins its broad habitat and habitat type: the backend refuses a save
  // that changes either with FEATURE_NOT_EDITABLE (400). That 400 is the one a
  // refused reference gets, so without the code the page blamed the reference
  // when one was submitted, and threw the user onto an error page when one was
  // not, losing the comment they had typed.
  // The dropdowns no longer offer a change that would stop a tree being a
  // tree (BMD-1172), so this is what a stale page or a crafted post meets:
  // the backend refuses with FEATURE_NOT_EDITABLE, which shares the 400 a
  // refused reference gets. Told apart by its code, it must not be pinned to
  // the reference, and must not cost the user the comment they typed.
  describe('when the backend refuses the edit as one this habitat cannot take', () => {
    const notEditable = {
      isBoom: true,
      output: { statusCode: statusCodes.badRequest },
      data: {
        res: { statusCode: statusCodes.badRequest },
        payload: { code: 'FEATURE_NOT_EDITABLE' }
      }
    }
    const refusedWording =
      'This habitat cannot be changed in that way, so nothing has been saved.'

    beforeEach(() => {
      vi.mocked(wreck.put).mockRejectedValue(notEditable)
    })

    test('Shows it in the error summary only, keeping the comment, with a changed reference', async () => {
      const { statusCode, result } = await postTree({
        broadHabitat: 'Grassland',
        habitatType: 'Modified grassland',
        habitatRef: 'T-9',
        comment: 'Worth keeping'
      })

      expect(statusCode).toBe(statusCodes.badRequest)
      expect(result).toContain('govuk-error-summary')
      expect(result).toContain(refusedWording)
      // The reference is valid: the refusal must not be pinned to it.
      expect(result).not.toContain('#habitatRef')
      expect(result).not.toContain('invalid habitat reference')
      // Nothing the user typed is lost.
      expect(result).toContain('>Worth keeping</textarea>')
      expect(result).toMatch(
        /id="habitatRef" name="habitatRef"[^>]*value="T-9"/
      )
    })

    test('Keeps the comment when the reference was not changed, instead of an error page', async () => {
      const { statusCode, result } = await postTree({
        broadHabitat: 'Grassland',
        habitatType: 'Modified grassland',
        comment: 'Worth keeping'
      })

      expect(statusCode).toBe(statusCodes.badRequest)
      expect(result).toContain(refusedWording)
      expect(result).toContain('>Worth keeping</textarea>')
    })
  })
})
