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
      units: {
        habitatsTotal: 1.23456789012345,
        treesTotal: 0.285
      }
    },
    postIntervention: {
      ...tradingSummaryFigures('areaHabitats'),
      units: {
        habitatsTotal: 1.64,
        treesTotal: 0,
        habitatsNetUnitChange: 0.12,
        habitatsNetUnitChangePercentage: 7.72
      }
    }
  }
}

/** What the backend derives for a project with no post-intervention file. */
const NO_INTERVENTION_STATUSES = {
  areaHabitats: { medium: null, low: null, overall: 'Not met' }
}

const baselineOnlyProject = {
  tradingRuleStatuses: NO_INTERVENTION_STATUSES,
  project: {
    name: 'Baseline only project',
    baseline: {
      units: {
        habitatsTotal: 1.23456789012345,
        treesTotal: 0.285
      }
    }
  }
}

/** The tile whose heading contains this text — tiles carry no ids. */
const tileContaining = (document, heading) =>
  all(document, '.app-unit-type-summary__tile').filter((tile) =>
    tile.textContent.includes(heading)
  )

/** Every element under any of `elements` that matches `selector`. */
const within = (elements, selector) =>
  elements.flatMap((element) => all(element, selector))

/** The text of every one of `elements`, joined. */
const textOf = (elements) =>
  elements.map((element) => element.textContent).join('')

/** The elements matching `selector` whose text is exactly `label`. */
const linksNamed = (root, selector, label) =>
  all(root, selector).filter((link) => link.textContent === label)

const NAVIGATION = 'nav[aria-label="Project summary"]'

const NET_PERCENTAGE_TILE = 'Total on-site net percentage change'
const TRADING_RULES_TILE = 'Trading Rules'

describe('area summary', () => {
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
      url: `/projects/${PROJECT_ID}/area-summary`,
      auth
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('Riverbank restoration')
    expect(result).toContain(
      '<h1 class="govuk-heading-xl govuk-!-margin-bottom-0">Area habitats</h1>'
    )
    expect(result).toContain('<h2 class="govuk-heading-m">Results</h2>')
    expect(result).toContain('class="app-grid-column-one-sixth"')
    expect(result).toContain('class="app-grid-column-five-sixths"')
  })

  test('renders a single Results section for area habitats only', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/area-summary`,
      auth
    })

    const document = parseHtml(result)

    expect(all(document, '.app-unit-type-summary')).toHaveLength(1)
    expect(all(document, '#area-habitats-heading')).toHaveLength(0)
    expect(
      linksNamed(document, '.app-unit-type-summary a', 'Area habitats')
    ).toHaveLength(0)
  })

  test('links the baseline action to the area baseline page', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/area-summary`,
      auth
    })

    const document = parseHtml(result)
    const baselineLink = linksNamed(document, 'a', 'View on-site area baseline')

    expect(baselineLink).toHaveLength(1)
    expect(baselineLink[0].getAttribute('href')).toBe(
      `/projects/${PROJECT_ID}/area-baseline`
    )
  })

  test('renders results values matching baseline and post-intervention data', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/area-summary`,
      auth
    })

    const document = parseHtml(result)
    const areaSummary = text(document, '.app-unit-type-summary')

    expect(areaSummary).toContain('7.72%')
    expect(areaSummary).toContain('1.52 units')
    expect(areaSummary).toContain('1.64 units')
    expect(areaSummary).toContain('0.12 units')
    expect(text(document, '.govuk-tag--red')).toBe('Not met')
  })

  test('renders the targets section with the worked example from the design', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/area-summary`,
      auth
    })

    const document = parseHtml(result)
    const targets = document
      .querySelector('#targets-heading')
      .closest('section')

    expect(targets.textContent).toContain('10%')
    expect(targets.textContent).toContain('1.67 units')
    expect(targets.textContent).toContain('0.03 units')
    expect(all(targets, 'a')).toHaveLength(0)
  })

  test('clamps unit deficit to zero when post-intervention meets the target, independently of the net percentage badge', async () => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: {
        project: {
          name: 'Riverbank restoration',
          baseline: { units: { habitatsTotal: 1, treesTotal: 0 } },
          postIntervention: {
            units: {
              habitatsTotal: 2,
              treesTotal: 0,
              habitatsNetUnitChange: 1,
              habitatsNetUnitChangePercentage: 5
            }
          }
        }
      }
    })

    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/area-summary`,
      auth
    })

    const document = parseHtml(result)
    const targets = document
      .querySelector('#targets-heading')
      .closest('section')
    const interventionLink = all(document, '.app-unit-type-summary a').filter(
      (link) =>
        link.textContent.trim() === 'View on-site area post intervention'
    )

    expect(targets.textContent).toContain('1.10 units')
    expect(targets.textContent).toContain('0.00 units')
    expect(text(document, '.govuk-tag--red')).toBe('Not met')
    expect(interventionLink).toHaveLength(1)
    expect(interventionLink[0].getAttribute('href')).toBe(
      `/projects/${PROJECT_ID}/area-post-intervention`
    )
  })

  test('renders a baseline-only project instead of redirecting, with deficit equal to units required', async () => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: baselineOnlyProject
    })

    const { result, statusCode } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/area-summary`,
      auth
    })

    expect(statusCode).toBe(statusCodes.ok)

    const document = parseHtml(result)
    const areaSummary = text(document, '.app-unit-type-summary')
    const targets = document
      .querySelector('#targets-heading')
      .closest('section')

    expect(areaSummary).toContain('-100.00%')
    expect(
      textOf(
        within(tileContaining(document, NET_PERCENTAGE_TILE), '.govuk-tag--red')
      )
    ).toBe('Not met')
    // A baseline with nothing delivered fails the trading rules too: there is
    // nothing to trade against.
    expect(
      textOf(
        within(tileContaining(document, TRADING_RULES_TILE), '.govuk-tag--red')
      )
    ).toBe('Not met')
    expect(result).toContain('Upload on-site post intervention file')
    expect(targets.textContent).toContain('1.67 units')
    expect(targets.textContent.match(/1\.67 units/g)).toHaveLength(2)
  })

  test('renders navigation with Summary linked and Area habitats current, no href', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/area-summary`,
      auth
    })

    const document = parseHtml(result)
    expect(text(document, `${NAVIGATION} [aria-current="page"]`)).toBe(
      'Area habitats'
    )
    expect(document.querySelector(`${NAVIGATION} a`).getAttribute('href')).toBe(
      `/projects/${PROJECT_ID}/project-summary`
    )
    expect(text(document, NAVIGATION)).toContain('Summary')
    expect(linksNamed(document, `${NAVIGATION} a`, 'Baseline')).toHaveLength(1)
    expect(
      linksNamed(document, `${NAVIGATION} a`, 'Baseline')[0].getAttribute(
        'href'
      )
    ).toBe(`/projects/${PROJECT_ID}/area-baseline`)
  })

  test('shows area trading links in navigation and results only with PI', async () => {
    const url = `/projects/${PROJECT_ID}/area-summary`
    const piResponse = await server.inject({ method: 'GET', url, auth })
    const piPage = parseHtml(piResponse.result)
    const [navLink] = linksNamed(piPage, `${NAVIGATION} a`, 'Trading rules')
    const [tileLink] = linksNamed(
      piPage,
      '.app-unit-type-summary a',
      'View area trading rules'
    )

    expect(navLink.getAttribute('href')).toBe(
      `/projects/${PROJECT_ID}/area-trading-summary`
    )
    expect(tileLink.getAttribute('href')).toBe(navLink.getAttribute('href'))

    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: baselineOnlyProject
    })
    const baselineResponse = await server.inject({ method: 'GET', url, auth })
    const baselinePage = parseHtml(baselineResponse.result)
    const baselineNav = text(baselinePage, NAVIGATION)

    expect(
      linksNamed(baselinePage, `${NAVIGATION} a`, 'Baseline')[0].getAttribute(
        'href'
      )
    ).toBe(`/projects/${PROJECT_ID}/area-baseline`)
    expect(baselineNav).not.toContain('Trading rules')
    expect(baselineNav).not.toContain('Post intervention')
    expect(
      linksNamed(
        baselinePage,
        '.app-unit-type-summary a',
        'View area trading rules'
      )
    ).toHaveLength(0)
  })

  test('shows Hedgerows and Watercourses nav links only when those habitats are present', async () => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: {
        project: {
          name: 'Mixed habitats',
          baseline: {
            units: { habitatsTotal: 1, treesTotal: 0 },
            hedgerows: [{ id: 'h1' }],
            watercourses: []
          }
        }
      }
    })

    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/area-summary`,
      auth
    })

    const document = parseHtml(result)
    const navigation = text(document, NAVIGATION)

    expect(navigation).toContain('Hedgerows')
    expect(navigation).not.toContain('Watercourses')
    expect(linksNamed(document, `${NAVIGATION} a`, 'Hedgerows')).toHaveLength(1)
    expect(linksNamed(document, `${NAVIGATION} a`, 'Baseline')).toHaveLength(1)
    expect(navigation).not.toContain('Post intervention')
    expect(all(document, '.app-project-navigation__child')).toHaveLength(1)
  })

  test('does not render the out-of-scope map or actions sections', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/area-summary`,
      auth
    })

    expect(result).not.toContain('View map')
    expect(result).not.toContain('flags for review')
  })

  test('renders the upload action with a return URL back to this page', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/area-summary`,
      auth
    })
    const href =
      `/projects/${PROJECT_ID}/upload-file?` +
      `returnUrl=%2Fprojects%2F${PROJECT_ID}%2Farea-summary`

    expect(result).toContain(`href="${href}"`)
  })

  test('uses safe display defaults for missing or malformed unit data', async () => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: {
        tradingRuleStatuses: NO_INTERVENTION_STATUSES,
        project: {
          baseline: {
            units: {
              habitatsTotal: 'not-a-number',
              treesTotal: Number.POSITIVE_INFINITY
            }
          }
        }
      }
    })

    const { result, statusCode } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/area-summary`,
      auth
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('>Project</span>')

    // Nothing to judge on the percentage, so no verdict there. The trading
    // rules are a different question and still have an answer: no
    // post-intervention file was uploaded.
    const document = parseHtml(result)
    expect(
      within(tileContaining(document, NET_PERCENTAGE_TILE), '.govuk-tag')
    ).toHaveLength(0)
    expect(
      textOf(
        within(tileContaining(document, TRADING_RULES_TILE), '.govuk-tag--red')
      )
    ).toBe('Not met')
  })

  test('shows N/A for the unit deficit, not a full deficit, when post-intervention data is present but incomplete', async () => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: {
        project: {
          name: 'Riverbank restoration',
          baseline: { units: { habitatsTotal: 1, treesTotal: 0 } },
          postIntervention: {
            units: {
              habitatsTotal: 'not-a-number',
              treesTotal: Number.POSITIVE_INFINITY
            }
          }
        }
      }
    })

    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/area-summary`,
      auth
    })

    const document = parseHtml(result)
    const areaSummary = text(document, '.app-unit-type-summary')
    const targets = document
      .querySelector('#targets-heading')
      .closest('section')

    expect(areaSummary).toContain('N/A')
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
      url: `/projects/${PROJECT_ID}/area-summary`,
      auth
    })

    expect(statusCode).toBe(statusCodes.notFound)
  })

  test('returns bad gateway when the backend is unavailable', async () => {
    vi.mocked(wreck.get).mockRejectedValue(new Error('Connection refused'))

    const { statusCode } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/area-summary`,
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
      url: `/projects/${PROJECT_ID}/area-summary`,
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
      url: `/projects/${PROJECT_ID}/area-summary`,
      auth
    })

    expect(statusCode).toBe(statusCodes.redirect)
    expect(headers.location).toBe(`/projects/${PROJECT_ID}/project-summary`)
  })

  test('rejects an invalid project id', async () => {
    const { statusCode } = await server.inject({
      method: 'GET',
      url: '/projects/not-a-uuid/area-summary',
      auth
    })

    expect(statusCode).toBe(statusCodes.badRequest)
    expect(wreck.get).not.toHaveBeenCalled()
  })

  test('requires authentication', async () => {
    const { statusCode, headers } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/area-summary`
    })

    expect(statusCode).toBe(statusCodes.redirect)
    expect(headers.location).toBe('/auth/forbidden')
  })

  test('requires an approved BNG completer role', async () => {
    const { statusCode, headers } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/area-summary`,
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

describe('area summary trading rules status', () => {
  let server

  // The backend derives these per request and returns them on the envelope,
  // beside `project` rather than inside it.
  const projectWithStatus = (overall) => ({
    ...projectWithPostIntervention,
    tradingRuleStatuses: {
      areaHabitats: { medium: 'Not met', low: 'Met', overall }
    }
  })

  const renderWith = async (payload) => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload
    })
    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/area-summary`,
      auth
    })
    return parseHtml(result)
  }

  const tradingRulesTile = (document) =>
    all(document, '.app-unit-type-summary__tile').filter((el) =>
      el.textContent.includes('Trading Rules')
    )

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
    const tile = tradingRulesTile(document)

    expect(textOf(within(tile, '.govuk-tag'))).toBe('Not met')
    expect(
      within(tile, '.govuk-tag').some((tag) =>
        tag.classList.contains('govuk-tag--red')
      )
    ).toBe(true)
  })

  test('shows Met in the trading rules tile', async () => {
    const document = await renderWith(projectWithStatus('Met'))
    const tile = tradingRulesTile(document)

    expect(textOf(within(tile, '.govuk-tag'))).toBe('Met')
    expect(
      within(tile, '.govuk-tag').some((tag) =>
        tag.classList.contains('govuk-tag--green')
      )
    ).toBe(true)
  })

  test('shows no status until the trading rules have been calculated', async () => {
    const document = await renderWith(projectWithPostIntervention)

    expect(within(tradingRulesTile(document), '.govuk-tag')).toHaveLength(0)
    expect(textOf(within(tradingRulesTile(document), 'a'))).toBe(
      'View area trading rules'
    )
    expect(
      within(tradingRulesTile(document), 'a')[0].getAttribute('href')
    ).toBe(`/projects/${PROJECT_ID}/area-trading-summary`)
  })

  // BMD-1247: nothing for the area trading summary to show.
  test.each([
    [
      'figures listing no habitat types',
      { tradingRules: { areaHabitats: { habitatTypes: [] } } }
    ],
    [
      'figures listing only a high distinctiveness habitat type',
      tradingSummaryFigures('areaHabitats', 'High')
    ]
  ])('keeps the verdict, with no link, for %s', async (_, figures) => {
    const payload = structuredClone(projectWithStatus('Met'))
    delete payload.project.postIntervention.tradingRules
    Object.assign(payload.project.postIntervention, figures)
    const document = await renderWith(payload)
    const tile = tradingRulesTile(document)

    expect(tile).toHaveLength(1)
    expect(textOf(tile)).toContain('View trading rules')
    expect(textOf(tile)).not.toContain('Not applicable')
    expect(textOf(within(tile, '.govuk-tag')).trim()).toBe('Met')
    expect(within(tile, 'a')).toHaveLength(0)
    expect(text(document, NAVIGATION)).not.toContain('Trading rules')
  })

  test('shows Not met when only a baseline has been uploaded', async () => {
    // Nothing has been delivered to trade against, so the rules cannot be met.
    // The backend reaches that verdict; the page only draws it.
    const document = await renderWith(baselineOnlyProject)

    expect(textOf(within(tradingRulesTile(document), '.govuk-tag'))).toBe(
      'Not met'
    )
    expect(
      within(tradingRulesTile(document), '.govuk-tag').some((tag) =>
        tag.classList.contains('govuk-tag--red')
      )
    ).toBe(true)
  })
})
