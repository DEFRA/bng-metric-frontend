import { createServer } from '../server.js'
import { all, parseHtml, text } from '../test-helpers/parse-html.js'
import { statusCodes } from '../common/constants.js'
import { wreck } from '../common/helpers/wreck-client.js'
import { tradingSummaryFigures } from '../common/test-helpers/trading-rules.js'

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
const NAVIGATION = 'nav[aria-label="Project summary"]'
const auth = {
  strategy: 'session',
  credentials: {
    sub: 'test-user',
    email: 'test@example.com',
    roles: ['aaa-bbb:bng completer:3']
  }
}

const projectWithPostIntervention = {
  project: {
    name: 'Riverbank restoration',
    baseline: {
      watercourses: [{}],
      units: { watercoursesTotal: 4.5 }
    },
    postIntervention: {
      ...tradingSummaryFigures('watercourses'),
      watercourses: [{}],
      units: {
        watercoursesTotal: 4.6,
        watercoursesNetUnitChange: 0.1,
        watercoursesNetUnitChangePercentage: 2.22
      }
    }
  }
}

const baselineOnlyProject = {
  project: {
    name: 'Baseline only project',
    baseline: {
      watercourses: [{}],
      units: { watercoursesTotal: 1.23456789012345 }
    }
  }
}

const postInterventionOnlyProject = {
  project: {
    name: 'Created watercourses project',
    baseline: {
      watercourses: [],
      units: { watercoursesTotal: 0 }
    },
    postIntervention: {
      watercourses: [{ retentionCategory: 'Created' }],
      units: {
        watercoursesTotal: 1.99,
        watercoursesNetUnitChange: 1.99,
        watercoursesNetUnitChangePercentage: null
      }
    }
  }
}

describe('watercourses summary', () => {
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
      payload: projectWithPostIntervention
    })
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  test('renders the page heading, project name and Results subheading', async () => {
    const { result, statusCode } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/watercourses-summary`,
      auth
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('Riverbank restoration')
    expect(result).toContain(
      '<h1 class="govuk-heading-xl govuk-!-margin-bottom-0">Watercourse habitats</h1>'
    )
    expect(result).toContain('<h2 class="govuk-heading-m">Results</h2>')
    expect(result).toContain('class="app-grid-column-one-sixth"')
    expect(result).toContain('class="app-grid-column-five-sixths"')
  })

  test('renders a "View on-site watercourses baseline" link in the On-site baseline tile', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/watercourses-summary`,
      auth
    })

    const document = parseHtml(result)
    const baselineLink = all(document, '.app-unit-type-summary a').filter(
      (link) => link.textContent.trim() === 'View on-site watercourses baseline'
    )

    expect(baselineLink).toHaveLength(1)
    expect(baselineLink[0].getAttribute('href')).toBe(
      `/projects/${PROJECT_ID}/watercourses-baseline-summary`
    )
  })

  test('links the post-intervention results tile to the habitat list', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/watercourses-summary`,
      auth
    })
    const document = parseHtml(result)
    const link = all(document, '.app-unit-type-summary a').filter(
      (item) =>
        item.textContent.trim() ===
        'View on-site watercourses post intervention'
    )

    expect(link).toHaveLength(1)
    expect(link[0].getAttribute('href')).toBe(
      `/projects/${PROJECT_ID}/watercourses-post-intervention`
    )
  })

  test('renders a single Results section for watercourses only, with no heading link', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/watercourses-summary`,
      auth
    })

    const document = parseHtml(result)

    expect(all(document, '.app-unit-type-summary')).toHaveLength(1)
    expect(all(document, '#watercourses-heading')).toHaveLength(0)
    expect(
      all(document, '.app-unit-type-summary a').filter(
        (link) => link.textContent === 'Watercourses'
      )
    ).toHaveLength(0)
  })

  test('renders results values matching baseline and post-intervention data', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/watercourses-summary`,
      auth
    })

    const document = parseHtml(result)
    const watercoursesSummary = text(document, '.app-unit-type-summary')

    expect(watercoursesSummary).toContain('2.22%')
    expect(watercoursesSummary).toContain('4.50 units')
    expect(watercoursesSummary).toContain('4.60 units')
    expect(watercoursesSummary).toContain('0.10 units')
    expect(text(document, '.govuk-tag--red')).toBe('Not met')
  })

  test('renders the targets section based on the watercourses baseline and post-intervention totals', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/watercourses-summary`,
      auth
    })

    const document = parseHtml(result)
    const targets = document
      .querySelector('#targets-heading')
      .closest('section')

    expect(targets.textContent).toContain('10%')
    expect(targets.textContent).toContain('4.95 units')
    expect(targets.textContent).toContain('0.35 units')
    expect(all(targets, 'a')).toHaveLength(0)
  })

  test('clamps unit deficit to zero when post-intervention meets the target, independently of the net percentage badge', async () => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: {
        project: {
          name: 'Riverbank restoration',
          baseline: { watercourses: [{}], units: { watercoursesTotal: 1 } },
          postIntervention: {
            watercourses: [{}],
            units: {
              watercoursesTotal: 2,
              watercoursesNetUnitChange: 1,
              watercoursesNetUnitChangePercentage: 5
            }
          }
        }
      }
    })

    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/watercourses-summary`,
      auth
    })

    const document = parseHtml(result)
    const targets = document
      .querySelector('#targets-heading')
      .closest('section')

    expect(targets.textContent).toContain('1.10 units')
    expect(targets.textContent).toContain('0.00 units')
    expect(text(document, '.govuk-tag--red')).toBe('Not met')
  })

  test('renders a baseline-only project instead of redirecting, with deficit equal to units required', async () => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: baselineOnlyProject
    })

    const { result, statusCode } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/watercourses-summary`,
      auth
    })

    expect(statusCode).toBe(statusCodes.ok)

    const document = parseHtml(result)
    const watercoursesSummary = text(document, '.app-unit-type-summary')
    const targets = document
      .querySelector('#targets-heading')
      .closest('section')

    expect(watercoursesSummary).toContain('-100.00%')
    expect(text(document, '.govuk-tag--red')).toBe('Not met')
    expect(result).toContain('Upload on-site post intervention file')
    expect(targets.textContent).toContain('1.36 units')
    expect(targets.textContent.match(/1\.36 units/g)).toHaveLength(2)
  })

  test('renders the post-intervention-only variant when watercourses only exist post-intervention', async () => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: postInterventionOnlyProject
    })

    const { result, statusCode } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/watercourses-summary`,
      auth
    })

    const document = parseHtml(result)
    const watercoursesSummary = text(document, '.app-unit-type-summary')
    const targets = document
      .querySelector('#targets-heading')
      .closest('section')
    const interventionLink = all(document, '.app-unit-type-summary a').filter(
      (link) =>
        link.textContent.trim() ===
        'View on-site watercourses post intervention'
    )

    expect(statusCode).toBe(statusCodes.ok)
    expect(watercoursesSummary).toContain('Not applicable')
    expect(all(document, '.app-unit-type-summary .govuk-tag')).toHaveLength(0)
    expect(watercoursesSummary).toContain('0.00 units')
    expect(watercoursesSummary).not.toContain('View on-site baseline')
    expect(watercoursesSummary).toContain('1.99 units')
    expect(interventionLink).toHaveLength(1)
    expect(interventionLink[0].getAttribute('href')).toBe(
      `/projects/${PROJECT_ID}/watercourses-post-intervention`
    )
    expect(watercoursesSummary).not.toContain(
      'Upload on-site post intervention file'
    )
    expect(targets.textContent).toContain('0.00 units')
    expect(targets.textContent).toContain('Not applicable')
    expect(targets.textContent).not.toContain('10%')
  })

  test('renders navigation with Summary linked and Watercourses current, no href', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/watercourses-summary`,
      auth
    })

    const document = parseHtml(result)

    expect(text(document, `${NAVIGATION} [aria-current="page"]`)).toBe(
      'Watercourses'
    )
    expect(all(document, `${NAVIGATION} a`)[0].getAttribute('href')).toBe(
      `/projects/${PROJECT_ID}/project-summary`
    )
    expect(text(document, NAVIGATION)).toContain('Summary')
    const postInterventionLink = all(document, `${NAVIGATION} a`).filter(
      (link) => link.textContent === 'Post intervention'
    )
    expect(postInterventionLink[0].getAttribute('href')).toBe(
      `/projects/${PROJECT_ID}/watercourses-post-intervention`
    )
  })

  test('shows the Area habitats and Hedgerows links, Hedgerows only when present', async () => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: {
        project: {
          name: 'Mixed habitats',
          baseline: {
            units: { watercoursesTotal: 4.5 },
            hedgerows: [],
            watercourses: [{ id: 'w1' }]
          }
        }
      }
    })

    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/watercourses-summary`,
      auth
    })

    const document = parseHtml(result)

    expect(text(document, NAVIGATION)).toContain('Area habitats')
    expect(text(document, NAVIGATION)).not.toContain('Hedgerows')
    expect(
      all(document, `${NAVIGATION} a`).filter(
        (link) => link.textContent === 'Area habitats'
      )
    ).toHaveLength(1)
  })

  test('does not render the out-of-scope map or actions sections', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/watercourses-summary`,
      auth
    })

    expect(result).not.toContain('View map')
    expect(result).not.toContain('flags for review')
  })

  test('renders the upload action with a return URL back to this page', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/watercourses-summary`,
      auth
    })
    const href =
      `/projects/${PROJECT_ID}/upload-file?` +
      `returnUrl=%2Fprojects%2F${PROJECT_ID}%2Fwatercourses-summary`

    expect(result).toContain(`href="${href}"`)
  })

  test('uses safe display defaults for missing or malformed unit data', async () => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: {
        project: {
          baseline: {
            units: { watercoursesTotal: 'not-a-number' }
          }
        }
      }
    })

    const { result, statusCode } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/watercourses-summary`,
      auth
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('>Project</span>')
    expect(result).not.toContain('Not met')
  })

  test('shows N/A for the unit deficit, not a full deficit, when post-intervention data is present but incomplete', async () => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: {
        project: {
          name: 'Riverbank restoration',
          baseline: { watercourses: [{}], units: { watercoursesTotal: 1 } },
          postIntervention: {
            watercourses: [{}],
            units: { watercoursesTotal: 'not-a-number' }
          }
        }
      }
    })

    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/watercourses-summary`,
      auth
    })

    const document = parseHtml(result)
    const targets = document
      .querySelector('#targets-heading')
      .closest('section')

    expect(text(document, '.app-unit-type-summary')).toContain('N/A')
    expect(targets.textContent).toContain('1.10 units')
    expect(targets.textContent).toContain('N/A')
    expect(targets.textContent).not.toMatch(/0\.00 units/)
  })

  test('returns not found when the backend cannot find the project', async () => {
    vi.mocked(wreck.get).mockRejectedValue(
      Object.assign(new Error('Not found'), {
        data: {
          isResponseError: true,
          res: { statusCode: statusCodes.notFound },
          payload: null
        }
      })
    )

    const { statusCode } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/watercourses-summary`,
      auth
    })

    expect(statusCode).toBe(statusCodes.notFound)
  })

  test('returns bad gateway when the backend is unavailable', async () => {
    vi.mocked(wreck.get).mockRejectedValue(new Error('Connection refused'))

    const { statusCode } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/watercourses-summary`,
      auth
    })

    expect(statusCode).toBe(statusCodes.badGateway)
  })

  test('returns bad gateway for an unsuccessful backend response', async () => {
    vi.mocked(wreck.get).mockRejectedValue(
      Object.assign(new Error('Service unavailable'), {
        data: {
          isResponseError: true,
          res: { statusCode: 503 },
          payload: null
        }
      })
    )

    const { statusCode } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/watercourses-summary`,
      auth
    })

    expect(statusCode).toBe(statusCodes.badGateway)
  })

  test('redirects a project without baseline data to project summary', async () => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: { project: { name: 'No baseline' } }
    })

    const { statusCode, headers } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/watercourses-summary`,
      auth
    })

    expect(statusCode).toBe(statusCodes.redirect)
    expect(headers.location).toBe(`/projects/${PROJECT_ID}/project-summary`)
  })

  test('rejects an invalid project id', async () => {
    const { statusCode } = await server.inject({
      method: 'GET',
      url: '/projects/not-a-uuid/watercourses-summary',
      auth
    })

    expect(statusCode).toBe(statusCodes.badRequest)
    expect(wreck.get).not.toHaveBeenCalled()
  })

  test('requires authentication', async () => {
    const { statusCode, headers } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/watercourses-summary`
    })

    expect(statusCode).toBe(statusCodes.redirect)
    expect(headers.location).toBe('/auth/forbidden')
  })

  test('requires an approved BNG completer role', async () => {
    const { statusCode, headers } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/watercourses-summary`,
      auth: {
        strategy: 'session',
        credentials: { ...auth.credentials, roles: [] }
      }
    })

    expect(statusCode).toBe(statusCodes.redirect)
    expect(headers.location).toBe('/auth/forbidden')
    expect(wreck.get).not.toHaveBeenCalled()
  })
})

describe('watercourses summary trading rules status', () => {
  let server

  const projectWithStatus = (overall) => ({
    ...projectWithPostIntervention,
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
      url: `/projects/${PROJECT_ID}/watercourses-summary`,
      auth
    })
    return parseHtml(result)
  }

  const tradingRulesTags = (document) =>
    all(document, '.app-unit-type-summary__tile')
      .filter((tile) => tile.textContent.includes('Trading Rules'))
      .flatMap((tile) => all(tile, '.govuk-tag'))

  const tradingRulesText = (document) =>
    all(document, '.app-unit-type-summary__tile')
      .filter((tile) => tile.textContent.includes('Trading Rules'))
      .map((tile) => tile.textContent)
      .join('')

  const tagText = (tags) => tags.map((tag) => tag.textContent).join('')

  const anyHasClass = (tags, className) =>
    tags.some((tag) => tag.classList.contains(className))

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

  test('shows Not met in the trading rules tile', async () => {
    const document = await renderWith(projectWithStatus('Not met'))
    const tags = tradingRulesTags(document)

    expect(tagText(tags)).toBe('Not met')
    expect(anyHasClass(tags, 'govuk-tag--red')).toBe(true)
  })

  test('shows Met in the trading rules tile', async () => {
    const document = await renderWith(projectWithStatus('Met'))
    const tags = tradingRulesTags(document)

    expect(tagText(tags)).toBe('Met')
    expect(anyHasClass(tags, 'govuk-tag--green')).toBe(true)
  })

  test('shows no status until the trading rules have been calculated', async () => {
    const document = await renderWith(projectWithPostIntervention)

    expect(tradingRulesTags(document)).toHaveLength(0)
    expect(tradingRulesText(document)).toContain(
      'View watercourses trading rules'
    )
  })

  test('shows no status when trading rules do not apply', async () => {
    // PI-only watercourses: the backend returns nulls. Unknown is not failed.
    const document = await renderWith({
      ...postInterventionOnlyProject,
      tradingRuleStatuses: {
        watercourses: { medium: null, low: null, overall: null }
      }
    })

    expect(tradingRulesTags(document)).toHaveLength(0)
  })

  test('shows Not met when only a baseline has been uploaded', async () => {
    const document = await renderWith({
      ...baselineOnlyProject,
      tradingRuleStatuses: {
        watercourses: { medium: 'Not met', low: null, overall: 'Not met' }
      }
    })

    const tags = tradingRulesTags(document)

    expect(tagText(tags)).toBe('Not met')
    expect(anyHasClass(tags, 'govuk-tag--red')).toBe(true)
  })
})
