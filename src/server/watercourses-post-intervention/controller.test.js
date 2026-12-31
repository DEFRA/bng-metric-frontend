import { createServer } from '../server.js'
import { all, cellUnder, parseHtml, text } from '../test-helpers/parse-html.js'
import { statusCodes } from '../common/constants.js'
import { wreck } from '../common/helpers/wreck-client.js'
import { tradingSummaryFigures } from '../common/test-helpers/trading-rules.js'
import { _resetCreatedAreaReferenceCache } from '../post-intervention-habitat-details/created-edit-reference.js'

vi.mock('../common/helpers/wreck-client.js', () => ({
  wreck: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    put: vi.fn(),
    delete: vi.fn()
  }
}))

const projectId = '11111111-1111-4111-8111-111111111111'
const pagePath = `/projects/${projectId}/watercourses-post-intervention`
const forbiddenPath = '/auth/forbidden'
const auth = {
  strategy: 'session',
  credentials: {
    sub: 'test-user',
    email: 'test@example.com',
    roles: ['aaa-bbb:bng completer:3']
  }
}

const retainedWatercourse = {
  featureId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  ref: 'W-A2',
  units: 0.5,
  sizeMetres: 1000,
  retentionCategory: 'Retained',
  baseline: {
    type: 'Rivers and streams',
    distinctiveness: 'V.High',
    distinctivenessScore: 8,
    condition: 'Fairly Poor',
    conditionScore: 1.5,
    watercourseEncroachment: 'Major',
    waterEncroachmentMultiplier: 0.5,
    riparianEncroachment: 'Major/Major',
    riparianEncroachmentMultiplier: 0.6
  },
  proposed: {
    type: 'Culvert',
    distinctiveness: 'High',
    distinctivenessScore: 6,
    condition: 'Good',
    conditionScore: 1,
    watercourseEncroachment: 'Minor',
    waterEncroachmentMultiplier: 0.7,
    riparianEncroachment: 'Minor/Minor',
    riparianEncroachmentMultiplier: 0.9
  }
}

const enhancedWatercourse = {
  featureId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  ref: 'W-A3',
  units: 0.4,
  sizeMetres: 800,
  retentionCategory: 'Enhanced',
  proposed: {
    type: 'Ditches',
    distinctiveness: 'Medium',
    distinctivenessScore: 4,
    condition: 'Good',
    conditionScore: 3,
    watercourseEncroachment: 'Minor',
    waterEncroachmentMultiplier: 0.8,
    riparianEncroachment: 'Minor/No Encroachment',
    riparianEncroachmentMultiplier: 0.98,
    standardTimeToTargetCondition: '10',
    advanceYears: 1,
    delayYears: 0,
    finalTimeToTargetCondition: '9 years (0.7)',
    difficulty: 'Low',
    difficultyMultiplier: 1,
    standardDifficulty: 'Medium'
  }
}

const createdWatercourseFirst = {
  featureId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  ref: 'W-A1',
  units: 0.74,
  sizeMetres: 500,
  retentionCategory: 'Created',
  proposed: {
    type: 'Canals',
    distinctiveness: 'Low',
    distinctivenessScore: 2,
    condition: 'Moderate',
    conditionScore: 2,
    watercourseEncroachment: 'No encroachment',
    waterEncroachmentMultiplier: 1,
    riparianEncroachment: 'Minor/Minor',
    riparianEncroachmentMultiplier: 0.8,
    standardTimeToTargetCondition: '1',
    advanceYears: 10,
    delayYears: 2,
    finalTimeToTargetCondition: '10 years (0.5555)',
    difficulty: 'Medium',
    difficultyMultiplier: 0.67
  }
}

const createdWatercourseSecond = {
  featureId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
  ref: 'W-A10',
  units: 0.01,
  sizeMetres: 100,
  retentionCategory: 'Created',
  proposed: {
    type: 'Culvert',
    distinctiveness: 'Low',
    distinctivenessScore: 2,
    condition: 'Poor',
    conditionScore: 1,
    watercourseEncroachment: 'N/A - Culvert',
    waterEncroachmentMultiplier: 1,
    riparianEncroachment: 'N/A - Culvert',
    riparianEncroachmentMultiplier: 1,
    standardTimeToTargetCondition: '5',
    advanceYears: 0,
    delayYears: 0,
    finalTimeToTargetCondition: '5 years (1)',
    difficulty: 'Low',
    difficultyMultiplier: 1
  }
}

const project = {
  project: {
    name: 'Riverbank restoration',
    baseline: {
      watercourses: [{}],
      hedgerows: [{}],
      units: { watercoursesTotal: 4.5 }
    },
    postIntervention: {
      ...tradingSummaryFigures('watercourses'),
      watercourses: [
        retainedWatercourse,
        enhancedWatercourse,
        createdWatercourseSecond,
        createdWatercourseFirst
      ],
      units: {
        watercoursesTotal: 4.6,
        watercoursesNetUnitChange: 0.1,
        watercoursesNetUnitChangePercentage: 2.22
      }
    }
  }
}

describe('watercourses post intervention', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })
  afterAll(async () => server.stop({ timeout: 0 }))
  // Braced, so it returns nothing: a function a hook returns is run as its
  // cleanup, which would call wreck.get with no URL.
  beforeEach(() => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: project
    })
  })
  afterEach(() => vi.clearAllMocks())

  test('renders the requested page content, summary tiles and upload return URL', async () => {
    const { result, statusCode } = await server.inject({
      method: 'GET',
      url: pagePath,
      auth
    })
    const document = parseHtml(result)

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('Post intervention for watercourses')
    expect(result).toContain('Watercourses results')
    expect(result).toContain('Watercourses habitat details')
    expect(result).toContain(
      `returnUrl=%2Fprojects%2F${projectId}%2Fwatercourses-post-intervention`
    )
    expect(text(document, '.app-unit-type-summary')).toContain('4.60 units')
    expect(text(document, '.app-unit-type-summary')).not.toContain(
      'View on-site watercourses post intervention'
    )
    expect(text(document, '.app-unit-type-summary')).not.toContain(
      'View on-site post intervention'
    )
  })

  test('renders safely when optional project data is missing', async () => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: {
        project: {
          baseline: { watercourses: [{}] }
        }
      }
    })

    const { result, statusCode } = await server.inject({
      method: 'GET',
      url: pagePath,
      auth
    })
    const document = parseHtml(result)

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('>Project</span>')
    expect(all(document, '.govuk-tabs__tab')).toHaveLength(0)
  })

  test('renders post-intervention as the current left-nav item', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: pagePath,
      auth
    })
    const document = parseHtml(result)
    const navigation = 'nav[aria-label="Project summary"]'

    expect(text(document, `${navigation} [aria-current="page"]`)).toBe(
      'Post intervention'
    )
    expect(
      all(document, `${navigation} a`).filter(
        (link) => link.textContent === 'Baseline'
      )
    ).toHaveLength(1)
    expect(text(document, navigation)).toContain('Hedgerows')
    const links = {}
    all(document, `${navigation} a`).forEach((link) => {
      links[link.textContent.trim()] = link.getAttribute('href')
    })
    expect(links).toMatchObject({
      Summary: `/projects/${projectId}/project-summary`,
      'Area habitats': `/projects/${projectId}/area-summary`,
      Hedgerows: `/projects/${projectId}/hedgerows-summary`,
      Watercourses: `/projects/${projectId}/watercourses-summary`,
      Baseline: `/projects/${projectId}/watercourses-baseline-summary`
    })
  })

  test('renders visible intervention tabs in retained, enhanced, created order', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: pagePath,
      auth
    })
    const document = parseHtml(result)
    const tabs = '.app-habitat-intervention-tabs'

    expect(
      all(document, `${tabs} .govuk-tabs__tab`).map((tab) =>
        tab.textContent.trim()
      )
    ).toEqual(['Retained', 'Enhanced', 'Created'])
    expect(
      text(document, `${tabs} .govuk-tabs__list-item--selected a`).trim()
    ).toBe('Retained')
    expect(all(document, `${tabs} a.govuk-tabs__tab`)).toHaveLength(3)
    expect(document.querySelector(tabs).getAttribute('data-module')).toBe(
      'govuk-tabs'
    )
    expect(all(document, `${tabs} .govuk-tabs__panel[hidden]`)).toHaveLength(0)
    expect(all(document, `${tabs} .govuk-table`)).toHaveLength(3)
    expect(text(document, '#retained h3')).toBe('Retained watercourse habitats')
    expect(text(document, '#enhanced h3')).toBe('Enhanced watercourse habitats')
    expect(text(document, '#created h3')).toBe('Created watercourse habitats')
  })

  test.each([undefined, null, ''])(
    'renders legacy Created rows with root category %j in the Created grid',
    async (retentionCategory) => {
      const legacy = {
        ...createdWatercourseFirst,
        retentionCategory,
        baseline: {
          ...retainedWatercourse.baseline,
          retentionCategory: 'Created'
        },
        proposed: { ...createdWatercourseFirst.proposed, delayYears: 0 }
      }
      if (retentionCategory === undefined) {
        delete legacy.retentionCategory
      }
      vi.mocked(wreck.get).mockResolvedValue({
        res: { statusCode: statusCodes.ok },
        payload: {
          project: {
            ...project.project,
            postIntervention: {
              ...project.project.postIntervention,
              watercourses: [legacy]
            }
          }
        }
      })
      const { result, statusCode } = await server.inject({
        method: 'GET',
        url: pagePath,
        auth
      })
      expect(statusCode).toBe(statusCodes.ok)
      const document = parseHtml(result)
      expect(text(document, '.govuk-tabs__tab').trim()).toBe('Created')
      expect(all(document, '#retained')).toHaveLength(0)
      const panel = document.querySelector('#created')
      const columns = all(panel, 'thead th').map((cell) =>
        cell.textContent.trim()
      )
      const cells = all(panel.querySelector('tbody tr'), 'td, th').map((cell) =>
        cell.textContent.trim()
      )
      expect(cells[columns.indexOf('Watercourse encroachment')]).toBe(
        'No encroachment (1)'
      )
      expect(cells[columns.indexOf('Riparian encroachment')]).toBe(
        'Minor/Minor (0.8)'
      )
      expect(cells[columns.indexOf('Advance')]).toBe('10 years')
      expect(cells[columns.indexOf('Delay')]).toBe('0 years')
      expect(panel.querySelector('tbody a').getAttribute('href')).toBe(
        `/post-intervention-habitat-details?featureId=${legacy.featureId}&projectId=${projectId}&returnUrl=${encodeURIComponent(pagePath)}`
      )
    }
  )

  test('renders retained columns, values, totals and unsorted headers', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: pagePath,
      auth
    })
    const document = parseHtml(result)
    const panel = document.querySelector('#retained')
    const headers = all(panel, 'thead th').map((heading) =>
      heading.textContent.trim()
    )
    const row = text(panel, 'tbody')

    expect(headers).toEqual([
      'Ref',
      'Status',
      'Units',
      'Size',
      'Habitat type',
      'Distinctiveness',
      'Condition',
      'Watercourse encroachment',
      'Riparian encroachment',
      'Strategic significance'
    ])
    expect(all(panel, 'th[aria-sort="none"]')).toHaveLength(headers.length)
    expect(text(panel, 'tbody a')).toBe('W-A2')
    expect(panel.querySelector('tbody a').getAttribute('href')).toBe(
      `/post-intervention-habitat-details?featureId=${retainedWatercourse.featureId}&projectId=${projectId}&returnUrl=${encodeURIComponent(pagePath)}`
    )
    expect(row).toContain('0.50')
    expect(row).toContain('1km')
    expect(row).toContain('Rivers and streams')
    expect(row).toContain('V.High (8)')
    expect(row).toContain('Fairly Poor (1.5)')
    expect(row).toContain('Major (0.5)')
    expect(row).toContain('Major/Major (0.6)')
    expect(row).toContain('Low (1)')
    expect(text(panel, 'tfoot')).toContain('Total')
    expect(text(panel, 'tfoot')).toContain('0.50')
    expect(text(panel, 'tfoot')).toContain('1km')
    expect(
      panel.querySelector('.moj-scrollable-pane').getAttribute('aria-label')
    ).toBe('Retained watercourse habitats')
  })

  test('renders enhanced columns and proposed target values without condition', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: pagePath,
      auth
    })
    const document = parseHtml(result)
    const panel = document.querySelector('#enhanced')
    const headers = all(panel, 'thead th').map((heading) =>
      heading.textContent.trim()
    )
    const row = text(panel, 'tbody')

    expect(headers).toEqual([
      'Ref',
      'Status',
      'Units',
      'Size',
      'Habitat type',
      'Distinctiveness',
      'Watercourse encroachment',
      'Riparian encroachment',
      'Strategic significance',
      'Target condition',
      'Standard time to target',
      'Advance',
      'Delay',
      'Final time to target',
      'Standard difficulty',
      'Applied difficulty'
    ])
    expect(row).toContain('Minor (0.8)')
    expect(row).toContain('Minor/No Encroachment (0.98)')
    expect(row).toContain('Good (3)')
    expect(row).toContain('10 years')
    expect(row).toContain('1 year')
    expect(row).toContain('0 years')
    expect(row).toContain('9 years (0.700)')
    // The standard band, not the applied Low (1) the advance earns.
    expect(cellUnder(panel, 'Standard difficulty')).toBe('Medium')
    expect(cellUnder(panel, 'Applied difficulty')).toBe('Low (1)')
  })

  test('sorts created rows naturally by reference and totals units and size', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: pagePath,
      auth
    })
    const document = parseHtml(result)
    const panel = document.querySelector('#created')
    const refs = all(panel, 'tbody a').map((link) => link.textContent)
    const footer = text(panel, 'tfoot')

    expect(refs).toEqual(['W-A1', 'W-A10'])
    expect(footer).toContain('Total')
    expect(footer).toContain('0.75')
    expect(footer).toContain('0.6km')
  })

  test.each([
    ['Retained', 'Retained'],
    ['Enhanced', 'Enhanced'],
    ['Created', 'Created']
  ])(
    'shows only the %s intervention tab when it is the only category',
    async (retentionCategory, expectedLabel) => {
      vi.mocked(wreck.get).mockResolvedValue({
        res: { statusCode: statusCodes.ok },
        payload: {
          project: {
            ...project.project,
            postIntervention: {
              ...project.project.postIntervention,
              watercourses: [{ retentionCategory }]
            }
          }
        }
      })

      const { result } = await server.inject({
        method: 'GET',
        url: pagePath,
        auth
      })
      const document = parseHtml(result)
      expect(text(document, '.govuk-tabs__tab').trim()).toBe(expectedLabel)
      expect(all(document, 'a.govuk-tabs__tab')).toHaveLength(1)
    }
  )

  test('uses post-intervention-only summary behaviour when no baseline watercourses exist', async () => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: {
        project: {
          name: 'Created watercourse',
          baseline: { watercourses: [], units: { watercoursesTotal: 0 } },
          postIntervention: project.project.postIntervention
        }
      }
    })

    const { result } = await server.inject({
      method: 'GET',
      url: pagePath,
      auth
    })
    const document = parseHtml(result)
    const navigation = 'nav[aria-label="Project summary"]'
    const watercoursesSummary = text(document, '.app-unit-type-summary')

    expect(text(document, `${navigation} [aria-current="page"]`)).toBe(
      'Post intervention'
    )
    expect(
      all(document, `${navigation} a`).filter(
        (link) => link.textContent === 'Baseline'
      )
    ).toHaveLength(0)
    expect(text(document, navigation)).not.toContain('Hedgerows')
    expect(watercoursesSummary).toContain('Not applicable')
    expect(all(document, '.app-unit-type-summary .govuk-tag')).toHaveLength(0)
    expect(watercoursesSummary).not.toContain('View on-site baseline')
    expect(watercoursesSummary).not.toContain(
      'Upload on-site post intervention file'
    )
  })

  describe('BMD-1050 AC11 Scenario B: a Created watercourse saved Incomplete', () => {
    const incompleteDitch = {
      featureId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
      ref: 'W-INC',
      retentionCategory: 'Created',
      units: null,
      status: 'Incomplete',
      sizeMetres: 120,
      proposed: {
        type: 'Ditches',
        condition: null,
        watercourseEncroachment: 'Minor',
        riparianEncroachment: 'Minor/Minor',
        strategicSignificance: 'High',
        strategicSignificanceCategory: null,
        strategicSignificanceScore: null,
        distinctiveness: null,
        distinctivenessScore: null,
        difficulty: null,
        difficultyMultiplier: null
      }
    }
    const watercourseReference = {
      habitatTypes: [
        {
          name: 'Ditches',
          distinctiveness: 'Medium',
          distinctivenessScore: 4,
          difficulty: 'Medium',
          difficultyMultiplier: 0.67,
          conditions: []
        }
      ],
      strategicSignificance: [
        { value: 'High', score: 1.15 },
        { value: 'Low', score: 1 }
      ],
      watercourseEncroachment: ['Minor'],
      riparianEncroachment: ['Minor/Minor'],
      timeMultipliers: {}
    }
    const withIncompleteDitch = () => {
      const result = structuredClone(project)
      result.project.postIntervention.watercourses = [incompleteDitch]
      return result
    }
    async function createdRow(payloadFor) {
      vi.mocked(wreck.get).mockImplementation(async (url) => payloadFor(url))
      const response = await server.inject({
        method: 'GET',
        url: pagePath,
        auth
      })
      expect(response.statusCode).toBe(statusCodes.ok)
      const document = parseHtml(response.result)
      const cells = all(document, '#created tbody tr')
        .filter((r) => r.querySelector('a')?.textContent === 'W-INC')
        .flatMap((r) => all(r, 'td'))
      const columns = all(document, '#created thead th').map((el) =>
        el.textContent.trim()
      )
      return (label) => cells[columns.indexOf(label)]
    }

    beforeEach(() => _resetCreatedAreaReferenceCache())

    test('shows zero units, its type distinctiveness and its saved significance, as a Created area does', async () => {
      const stored = withIncompleteDitch()
      const snapshot = structuredClone(stored)
      const cell = await createdRow((url) => ({
        res: { statusCode: statusCodes.ok },
        payload: url.endsWith('/reference/watercourse-creation')
          ? watercourseReference
          : stored
      }))
      expect(cell('Units').textContent.trim()).toBe('0.00')
      expect(cell('Units').getAttribute('data-sort-value')).toBe('0')
      expect(cell('Distinctiveness').textContent.trim()).toBe('Medium (4)')
      expect(cell('Strategic significance').textContent.trim()).toBe(
        'High (1.15)'
      )
      expect(cell('Target condition').textContent.trim()).toBe('')
      expect(stored).toEqual(snapshot)
    })

    test('still shows zero units when the creation reference is unavailable', async () => {
      const stored = withIncompleteDitch()
      const cell = await createdRow((url) =>
        url.endsWith('/reference/watercourse-creation')
          ? {
              res: { statusCode: statusCodes.internalServerError },
              payload: {}
            }
          : { res: { statusCode: statusCodes.ok }, payload: stored }
      )
      expect(cell('Units').textContent.trim()).toBe('0.00')
      expect(cell('Distinctiveness').textContent.trim()).toBe('')
    })

    test('a saved zero shows 0.00 and keeps the saved values the row has', async () => {
      const stored = withIncompleteDitch()
      Object.assign(stored.project.postIntervention.watercourses[0], {
        units: 0
      })
      Object.assign(stored.project.postIntervention.watercourses[0].proposed, {
        distinctiveness: 'High',
        distinctivenessScore: 6
      })
      const cell = await createdRow((url) => ({
        res: { statusCode: statusCodes.ok },
        payload: url.endsWith('/reference/watercourse-creation')
          ? watercourseReference
          : stored
      }))
      expect(cell('Units').textContent.trim()).toBe('0.00')
      expect(cell('Distinctiveness').textContent.trim()).toBe('High (6)')
    })
  })

  // BMD-1047 AC2: an incomplete Enhanced watercourse shows zero units, as an
  // Enhanced area habitat and hedgerow do (BMD-1045, BMD-1046).
  test('shows an Enhanced watercourse with no units as zero', async () => {
    const stored = structuredClone(project)
    stored.project.postIntervention.watercourses = [
      { ...enhancedWatercourse, units: null, status: 'Incomplete' }
    ]
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: stored
    })
    const response = await server.inject({ method: 'GET', url: pagePath, auth })
    const document = parseHtml(response.result)
    const columns = all(document, '#enhanced thead th').map((el) =>
      el.textContent.trim()
    )
    const row = all(document, '#enhanced tbody tr').filter(
      (r) => r.querySelector('a')?.textContent === enhancedWatercourse.ref
    )
    const cells = row.flatMap((r) => all(r, 'td'))
    expect(row).toHaveLength(1)
    expect(cells[columns.indexOf('Units')].textContent.trim()).toBe('0.00')
  })

  test('redirects a project without baseline data to project summary', async () => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: { project: { name: 'No baseline' } }
    })

    const { statusCode, headers } = await server.inject({
      method: 'GET',
      url: pagePath,
      auth
    })

    expect(statusCode).toBe(statusCodes.redirect)
    expect(headers.location).toBe(`/projects/${projectId}/project-summary`)
  })

  test('rejects an invalid project id', async () => {
    const { statusCode } = await server.inject({
      method: 'GET',
      url: '/projects/not-a-uuid/watercourses-post-intervention',
      auth
    })

    expect(statusCode).toBe(statusCodes.badRequest)
    expect(wreck.get).not.toHaveBeenCalled()
  })

  test('requires authentication', async () => {
    const { statusCode, headers } = await server.inject({
      method: 'GET',
      url: pagePath
    })

    expect(statusCode).toBe(statusCodes.redirect)
    expect(headers.location).toBe(forbiddenPath)
    expect(wreck.get).not.toHaveBeenCalled()
  })

  test('requires an approved BNG completer role', async () => {
    const { statusCode, headers } = await server.inject({
      method: 'GET',
      url: pagePath,
      auth: {
        strategy: 'session',
        credentials: { ...auth.credentials, roles: [] }
      }
    })

    expect(statusCode).toBe(statusCodes.redirect)
    expect(headers.location).toBe(forbiddenPath)
    expect(wreck.get).not.toHaveBeenCalled()
  })
})

describe('watercourses post intervention trading rules status', () => {
  let server

  const projectWithStatus = (overall) => ({
    ...project,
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
      url: pagePath,
      auth
    })
    return parseHtml(result)
  }

  const tagsInTile = (document, heading) =>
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
    const tags = tagsInTile(document, 'Trading Rules')

    expect(tags.map((tag) => tag.textContent).join('')).toBe('Met')
    expect(tags.some((tag) => tag.classList.contains('govuk-tag--green'))).toBe(
      true
    )
  })

  test('shows Not met in the trading rules tile', async () => {
    const document = await renderWith(projectWithStatus('Not met'))
    const tags = tagsInTile(document, 'Trading Rules')

    expect(tags.map((tag) => tag.textContent).join('')).toBe('Not met')
    expect(tags.some((tag) => tag.classList.contains('govuk-tag--red'))).toBe(
      true
    )
  })

  test('shows no status when the backend returns no verdict', async () => {
    const document = await renderWith(project)

    expect(tagsInTile(document, 'Trading Rules')).toHaveLength(0)
  })
})
