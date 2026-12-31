import { createServer } from '../server.js'
import { statusCodes } from '../common/constants.js'
import { wreck } from '../common/helpers/wreck-client.js'
import { allTradingSummaryFigures } from '../common/test-helpers/trading-rules.js'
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

const project = {
  project: {
    name: 'Riverbank restoration',
    baseline: {
      habitats: [{}],
      hedgerows: [{}],
      watercourses: [{}],
      units: {
        habitatsTotal: 1.23456789012345,
        treesTotal: 0.285,
        hedgerowsTotal: 4.5,
        watercoursesTotal: 3
      }
    }
  }
}

const projectWithPostIntervention = {
  project: {
    name: 'Riverbank restoration',
    baseline: {
      habitats: [{}],
      hedgerows: [{}],
      watercourses: [{}],
      units: {
        habitatsTotal: 8,
        treesTotal: 2,
        hedgerowsTotal: 4,
        watercoursesTotal: 10
      }
    },
    postIntervention: {
      habitats: [{}],
      hedgerows: [{}],
      watercourses: [{}],
      ...allTradingSummaryFigures(),
      units: {
        habitatsTotal: 11,
        treesTotal: 5,
        hedgerowsTotal: 6,
        watercoursesTotal: 5,
        // The backend's habitats-prefixed net fields represent all area units,
        // including trees: (11 + 5) - (8 + 2) = 6, or 60%.
        habitatsNetUnitChange: 6,
        habitatsNetUnitChangePercentage: 60,
        hedgerowsNetUnitChange: 2,
        hedgerowsNetUnitChangePercentage: 50,
        watercoursesNetUnitChange: -5,
        watercoursesNetUnitChangePercentage: -50
      }
    }
  }
}

// The text of the unit type summaries alone, without the site details below
// them, whose area tile also reads N/A when the baseline has no stored sizes.
function unitSummariesText(html) {
  return text(parseHtml(html), '.app-unit-type-summary')
}

function removeHabitatTypes(upload, habitatTypes) {
  for (const habitatType of habitatTypes) {
    upload[habitatType] = []
    upload.units[`${habitatType}Total`] = 0
    const netUnitChange = `${habitatType}NetUnitChange`
    const netPercentageChange = `${habitatType}NetUnitChangePercentage`
    if (Object.hasOwn(upload.units, netUnitChange)) {
      upload.units[netUnitChange] = 0
      upload.units[netPercentageChange] = null
    }
  }
}

function projectWithoutHabitatTypes(
  habitatTypes,
  withPostIntervention,
  stripFrom = 'both'
) {
  const baseline = {
    habitats: [{}],
    hedgerows: [{}],
    watercourses: [{}],
    units: {
      habitatsTotal: 1,
      treesTotal: 0,
      hedgerowsTotal: 1,
      watercoursesTotal: 1
    }
  }
  if (stripFrom === 'baseline' || stripFrom === 'both') {
    removeHabitatTypes(baseline, habitatTypes)
  }

  const projectData = { name: 'Area project', baseline }

  if (withPostIntervention) {
    const postIntervention = {
      habitats: [{}],
      hedgerows: [{}],
      watercourses: [{}],
      units: {
        habitatsTotal: 2,
        treesTotal: 0,
        habitatsNetUnitChange: 1,
        habitatsNetUnitChangePercentage: 100,
        hedgerowsTotal: 2,
        hedgerowsNetUnitChange: 1,
        hedgerowsNetUnitChangePercentage: 100,
        watercoursesTotal: 2,
        watercoursesNetUnitChange: 1,
        watercoursesNetUnitChangePercentage: 100
      }
    }
    if (stripFrom === 'postIntervention' || stripFrom === 'both') {
      removeHabitatTypes(postIntervention, habitatTypes)
    }
    projectData.postIntervention = postIntervention
  }

  return { project: projectData }
}

describe('project summary', () => {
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
      payload: project
    })
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  test('renders the baseline-only summary and project name', async () => {
    const { result, statusCode } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/project-summary`,
      auth
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('Riverbank restoration')
    expect(result).toContain(
      'class="govuk-width-container app-width-container--wide"'
    )
    expect(result).toContain(
      'class="govuk-grid-row app-project-summary-layout"'
    )
    expect(result).toContain('class="app-grid-column-one-sixth"')
    expect(result).toContain('class="app-grid-column-five-sixths"')
    expect(result).toContain(
      '<h1 class="govuk-heading-xl govuk-!-margin-bottom-0">Summary</h1>'
    )
    expect(result).toContain('Area habitats')
    expect(result).toContain('Hedgerows')
    expect(result).toContain('Watercourses')
    expect(result.match(/Total on-site net percentage change/g)).toHaveLength(3)
    expect(result.match(/-100.00%/g)).toHaveLength(3)
    // One net-gain verdict per unit type. No trading-rules verdict: this
    // payload carries no `tradingRuleStatuses`, which is what the backend
    // returns when the figures have not been calculated.
    expect(result.match(/Not met/g)).toHaveLength(3)
    expect(result.match(/Trading Rules/g)).toHaveLength(3)
  })

  describe('site details (BMD-1252)', () => {
    function siteDetailsTiles(document) {
      return all(document, '.app-site-details__tile').map((tile) => ({
        label: text(tile, 'h3').trim(),
        value: text(tile, 'p').trim()
      }))
    }

    async function loadSummary() {
      const { result } = await server.inject({
        method: 'GET',
        url: `/projects/${PROJECT_ID}/project-summary`,
        auth
      })
      return parseHtml(result)
    }

    test('shows the target and the red line boundary area, after the unit types', async () => {
      vi.mocked(wreck.get).mockResolvedValue({
        res: { statusCode: statusCodes.ok },
        payload: {
          project: {
            ...project.project,
            baseline: {
              ...project.project.baseline,
              habitatSizes: {
                site: { totalSquareMetres: 12300 },
                areaHabitats: { totalSquareMetres: 12463 }
              }
            }
          }
        }
      })

      const document = await loadSummary()

      expect(text(document, '.app-site-details h2')).toBe('Site details')
      expect(all(document, '.app-site-details h2 a')).toHaveLength(0)
      expect(siteDetailsTiles(document)).toEqual([
        { label: 'Biodiversity Net Gain target percentage', value: '10%' },
        { label: 'Red line boundary area', value: '1.23ha' }
      ])
      expect(
        all(document, 'main h2').map((heading) => heading.textContent.trim())
      ).toEqual(['Area habitats', 'Hedgerows', 'Watercourses', 'Site details'])
    })

    test('shows N/A for the area when the baseline has no stored sizes', async () => {
      const document = await loadSummary()

      expect(siteDetailsTiles(document)).toEqual([
        { label: 'Biodiversity Net Gain target percentage', value: '10%' },
        { label: 'Red line boundary area', value: 'N/A' }
      ])
    })
  })

  test('has no Reports link, and no site report download (BMD-1141)', async () => {
    const { result, statusCode } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/project-summary`,
      auth
    })

    expect(statusCode).toBe(statusCodes.ok)
    const document = parseHtml(result)
    expect(all(document, '[data-testid="site-report-link"]')).toHaveLength(0)
    expect(
      all(document, 'nav a').filter((el) => el.textContent.trim() === 'Reports')
    ).toHaveLength(0)
  })

  test('has no Reports page any more (BMD-1141)', async () => {
    const { statusCode } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/reports`,
      auth
    })

    expect(statusCode).toBe(statusCodes.notFound)
  })

  test('offers the metric in both formats from an Actions table (BMD-1141 AC1)', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/project-summary`,
      auth
    })

    const document = parseHtml(result)
    const actions = '[data-testid="project-actions"]'
    expect(text(document, `${actions} caption`).trim()).toBe('Actions')
    expect(
      all(document, `${actions} thead th`).map((el) => el.textContent.trim())
    ).toEqual(['Description', 'Link'])
    // The download row is always the last one (BMD-1111 AC2).
    const downloadRow = all(document, `${actions} tbody tr`).at(-1)
    expect(downloadRow.firstElementChild.textContent.trim()).toBe(
      'Download metric calculation spreadsheet'
    )
    const xlsm = document.querySelector('[data-testid="metric-xlsm-link"]')
    const xlsx = document.querySelector('[data-testid="metric-xlsx-link"]')
    expect(xlsm.getAttribute('href')).toBe(
      `/projects/${PROJECT_ID}/metric.xlsm`
    )
    expect(xlsx.getAttribute('href')).toBe(
      `/projects/${PROJECT_ID}/metric.xlsx`
    )
    expect(text(document, '[data-testid="metric-xlsm-link"]')).toContain(
      'Macro enabled (.xlsm)'
    )
    expect(text(document, '[data-testid="metric-xlsx-link"]')).toContain(
      'Macro disabled (.xlsx)'
    )
    // The browser saves on content-disposition; a download attribute would
    // turn an error page into a failed download.
    expect(xlsm.getAttribute('download')).toBeNull()
  })

  describe('actions still to do (BMD-1111)', () => {
    const completeDetails = {
      surveyCompleters: 'A Surveyor',
      surveyCompletionDate: '01/06/2026',
      applicant: 'An Applicant',
      localPlanningAuthorityReference: 'E60000001'
    }

    async function actionRowsFor(projectData) {
      vi.mocked(wreck.get).mockResolvedValue({
        res: { statusCode: statusCodes.ok },
        payload: { project: projectData }
      })
      const { result } = await server.inject({
        method: 'GET',
        url: `/projects/${PROJECT_ID}/project-summary`,
        auth
      })
      const document = parseHtml(result)
      return all(document, '[data-testid="project-actions"] tbody tr').map(
        (row) => {
          const cells = row.children
          const link = cells[1].querySelector('a')
          return {
            description: cells[0].textContent.trim(),
            linkText: link.textContent.trim(),
            href: link.getAttribute('href')
          }
        }
      )
    }

    test('shows only the download row when nothing is left to do (AC2)', async () => {
      const rows = await actionRowsFor({
        ...project.project,
        details: completeDetails
      })

      expect(rows.map(({ description }) => description)).toEqual([
        'Download metric calculation spreadsheet'
      ])
    })

    test('lists incomplete baseline habitats, then project details, above the download row (AC2, AC3, AC5)', async () => {
      const rows = await actionRowsFor({
        ...project.project,
        baseline: {
          ...project.project.baseline,
          habitats: [{ status: 'Incomplete' }, { status: 'Complete' }],
          trees: [{ status: 'Incomplete' }],
          hedgerows: [{ status: 'Incomplete' }],
          watercourses: [{ status: 'Complete' }]
        }
      })

      expect(rows.slice(0, -1)).toEqual([
        {
          description:
            '2 incomplete baseline area habitat records. (Entries may have been removed as part of the data validation process)',
          linkText: 'View baseline area habitats list',
          href: `/projects/${PROJECT_ID}/area-baseline`
        },
        {
          description:
            '1 incomplete baseline hedgerow habitat record. (Entries may have been removed as part of the data validation process)',
          linkText: 'View baseline hedgerows list',
          href: `/projects/${PROJECT_ID}/hedgerows-baseline`
        },
        {
          description: 'Complete your project details',
          linkText: 'View and update project details',
          href: `/project-details/${PROJECT_ID}?returnUrl=%2Fprojects%2F${PROJECT_ID}%2Fproject-summary`
        }
      ])
      expect(rows.at(-1).description).toBe(
        'Download metric calculation spreadsheet'
      )
    })

    test('links incomplete post-intervention habitats to their tab, Enhanced before Created (AC4, AC7)', async () => {
      const rows = await actionRowsFor({
        ...projectWithPostIntervention.project,
        details: completeDetails,
        postIntervention: {
          ...projectWithPostIntervention.project.postIntervention,
          habitats: [{ status: 'Incomplete', retentionCategory: 'Created' }],
          hedgerows: [{ status: 'Incomplete', retentionCategory: 'Retained' }],
          watercourses: [
            { status: 'Incomplete', retentionCategory: 'Enhanced' },
            { status: 'Incomplete', retentionCategory: 'Enhanced' }
          ]
        }
      })

      expect(rows.slice(0, -1)).toEqual([
        {
          description:
            '2 incomplete enhanced watercourse habitat records. (Entries may have been removed as part of the data validation process)',
          linkText: 'View enhanced watercourses list',
          href: `/projects/${PROJECT_ID}/watercourses-post-intervention#enhanced`
        },
        {
          description:
            '1 incomplete created area habitat record. (Entries may have been removed as part of the data validation process)',
          linkText: 'View created area habitats list',
          href: `/projects/${PROJECT_ID}/area-post-intervention#created`
        }
      ])
    })
    test('shows the flags row when flags are the only action (BMD-1202 AC1, AC3, AC4)', async () => {
      vi.mocked(wreck.get).mockResolvedValue({
        res: { statusCode: statusCodes.ok },
        payload: {
          project: {
            ...project.project,
            details: completeDetails,
            baseline: {
              ...project.project.baseline,
              habitats: [{ status: 'Complete', orangeFlags: ['FLAG7'] }],
              watercourses: [
                { status: 'Complete', orangeFlags: ['FLAG7', 'FLAG10'] }
              ]
            }
          }
        }
      })
      const { result } = await server.inject({
        method: 'GET',
        url: `/projects/${PROJECT_ID}/project-summary`,
        auth
      })
      const document = parseHtml(result)

      expect(
        text(document, '[data-testid="project-actions"] caption').trim()
      ).toBe('Actions')
      // Every row, in order: the flags row, then the download row, and no
      // other action.
      expect(
        all(document, '[data-testid="project-actions"] tbody tr').map((row) =>
          row.firstElementChild.textContent.trim()
        )
      ).toEqual([
        '3 flags to review',
        'Download metric calculation spreadsheet'
      ])
      const link = document.querySelector('[data-testid="action-flags"]')
      expect(text(document, '[data-testid="action-flags"]').trim()).toBe(
        'View flags'
      )
      expect(link.getAttribute('href')).toBe(`/projects/${PROJECT_ID}/flags`)
      expect(link.getAttribute('target')).toBeNull()
      expect(
        all(document, 'nav[aria-label="Project summary"] li')
          .map((el) => el.textContent.trim())
          .slice(0, 3)
      ).toEqual(['Summary', 'Flags', 'Area habitats'])
    })

    test('lists each Enhanced watercourse with a unit loss error first, by reference, linking to its details page', async () => {
      const lossOn = (featureId, ref) => ({
        status: 'Complete',
        featureId,
        ref,
        retentionCategory: 'Enhanced',
        enhancementUnitLoss: true
      })
      const rows = await actionRowsFor({
        ...projectWithPostIntervention.project,
        details: completeDetails,
        postIntervention: {
          ...projectWithPostIntervention.project.postIntervention,
          habitats: [{ status: 'Incomplete', retentionCategory: 'Created' }],
          watercourses: [
            lossOn('66666666-6666-4666-8666-666666666666', 'R006'),
            {
              status: 'Complete',
              ref: 'R004',
              retentionCategory: 'Enhanced',
              enhancementUnitLoss: false
            },
            lossOn('22222222-2222-4222-8222-222222222222', 'R002')
          ]
        }
      })

      expect(rows.slice(0, 2)).toEqual([
        {
          description: '1 invalid enhancement',
          linkText: 'View habitat R002',
          href: `/post-intervention-habitat-details?featureId=22222222-2222-4222-8222-222222222222&projectId=${PROJECT_ID}`
        },
        {
          description: '1 invalid enhancement',
          linkText: 'View habitat R006',
          href: `/post-intervention-habitat-details?featureId=66666666-6666-4666-8666-666666666666&projectId=${PROJECT_ID}`
        }
      ])
      expect(rows.slice(2).map(({ description }) => description)).toEqual([
        '1 incomplete created area habitat record. (Entries may have been removed as part of the data validation process)',
        'Download metric calculation spreadsheet'
      ])
    })
  })

  test('formats baseline, zero post-intervention and negative net units', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/project-summary`,
      auth
    })

    expect(result).toContain('1.52 units')
    expect(result).toContain('-1.52 units')
    expect(result).toContain('4.50 units')
    expect(result).toContain('-4.50 units')
    expect(result).toContain('3.00 units')
    expect(result).toContain('-3.00 units')
    expect(result.match(/0.00 units/g)).toHaveLength(3)
  })

  test('renders upload actions pointing to the new chooser with a summary return URL', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/project-summary`,
      auth
    })
    const href =
      `/projects/${PROJECT_ID}/upload-file?` +
      `returnUrl=%2Fprojects%2F${PROJECT_ID}%2Fproject-summary`

    expect(result.split(`href="${href}"`)).toHaveLength(5)
  })

  test('renders navigation links, trading rules, and project details', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/project-summary`,
      auth
    })

    const document = parseHtml(result)
    const navigation = 'nav[aria-label="Project summary"]'

    expect(all(document, navigation)).toHaveLength(1)
    expect(all(document, `${navigation} li`)).toHaveLength(5)
    expect(text(document, `${navigation} [aria-current="page"]`)).toBe(
      'Summary'
    )
    expect(
      all(document, `${navigation} a`).map((link) => ({
        text: link.textContent,
        href: link.getAttribute('href')
      }))
    ).toEqual([
      { text: 'Area habitats', href: `/projects/${PROJECT_ID}/area-summary` },
      { text: 'Hedgerows', href: `/projects/${PROJECT_ID}/hedgerows-summary` },
      {
        text: 'Watercourses',
        href: `/projects/${PROJECT_ID}/watercourses-summary`
      },
      {
        text: 'Project details',
        href: `/project-details/${PROJECT_ID}?returnUrl=${encodeURIComponent(`/projects/${PROJECT_ID}/project-summary`)}`
      }
    ])
    expect(result).toContain('View trading rules')
    expect(result).not.toContain('>View trading rules</a>')
    expect(result).not.toContain('View project details')
    expect(result).not.toContain('app-project-summary__actions')
    expect(result).not.toContain('Submit metric')
  })

  test('links only the area Trading Rules tile when PI is uploaded', async () => {
    const url = `/projects/${PROJECT_ID}/project-summary`
    const baselineResponse = await server.inject({ method: 'GET', url, auth })
    const baselinePage = parseHtml(baselineResponse.result)
    const baselineArea = baselinePage
      .querySelector('#area-habitats-heading')
      .closest('section')

    expect(
      all(baselineArea, 'a').filter(
        (link) => link.textContent === 'View area trading rules'
      )
    ).toHaveLength(0)

    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: projectWithPostIntervention
    })
    const piResponse = await server.inject({ method: 'GET', url, auth })
    const document = parseHtml(piResponse.result)
    const area = document
      .querySelector('#area-habitats-heading')
      .closest('section')
    const tradingLink = all(area, 'a').filter(
      (link) => link.textContent === 'View area trading rules'
    )

    expect(tradingLink).toHaveLength(1)
    expect(tradingLink[0].getAttribute('href')).toBe(
      `/projects/${PROJECT_ID}/area-trading-summary`
    )
    expect(
      document.querySelector('#hedgerows-heading').closest('section')
        .textContent
    ).not.toContain('View area trading rules')
  })

  test('links each unit-type tile title to its summary page', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/project-summary`,
      auth
    })

    const document = parseHtml(result)
    const areaHeadingLink = all(document, '#area-habitats-heading a')
    const hedgerowsHeadingLink = all(document, '#hedgerows-heading a')
    const watercoursesHeadingLink = all(document, '#watercourses-heading a')

    expect(areaHeadingLink).toHaveLength(1)
    expect(areaHeadingLink[0].getAttribute('href')).toBe(
      `/projects/${PROJECT_ID}/area-summary`
    )
    expect(areaHeadingLink[0].textContent.trim()).toBe('Area habitats')
    expect(hedgerowsHeadingLink).toHaveLength(1)
    expect(hedgerowsHeadingLink[0].getAttribute('href')).toBe(
      `/projects/${PROJECT_ID}/hedgerows-summary`
    )
    expect(hedgerowsHeadingLink[0].textContent.trim()).toBe('Hedgerows')
    expect(watercoursesHeadingLink).toHaveLength(1)
    expect(watercoursesHeadingLink[0].getAttribute('href')).toBe(
      `/projects/${PROJECT_ID}/watercourses-summary`
    )
    expect(watercoursesHeadingLink[0].textContent.trim()).toBe('Watercourses')
  })

  test('links the Area habitats baseline action to the area baseline page', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/project-summary`,
      auth
    })

    const document = parseHtml(result)
    const linksIn = (headingId) =>
      all(document.querySelector(`#${headingId}`).closest('section'), 'a')
    const baselineLink = linksIn('area-habitats-heading').filter(
      (link) => link.textContent === 'View on-site area baseline'
    )

    expect(baselineLink).toHaveLength(1)
    expect(baselineLink[0].getAttribute('href')).toBe(
      `/projects/${PROJECT_ID}/area-baseline`
    )
    const hedgerowsBaselineLink = linksIn('hedgerows-heading').filter(
      (link) => link.textContent === 'View on-site hedgerows baseline'
    )

    expect(hedgerowsBaselineLink).toHaveLength(1)
    expect(hedgerowsBaselineLink[0].getAttribute('href')).toBe(
      `/projects/${PROJECT_ID}/hedgerows-baseline`
    )
    const watercoursesBaselineLink = linksIn('watercourses-heading').filter(
      (link) => link.textContent === 'View on-site watercourses baseline'
    )

    expect(watercoursesBaselineLink).toHaveLength(1)
    expect(watercoursesBaselineLink[0].getAttribute('href')).toBe(
      `/projects/${PROJECT_ID}/watercourses-baseline-summary`
    )
  })

  test('links the Hedgerows post-intervention action to the hedgerows post-intervention page', async () => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: projectWithPostIntervention
    })

    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/project-summary`,
      auth
    })

    const document = parseHtml(result)
    const interventionLink = all(
      document.querySelector('#hedgerows-heading').closest('section'),
      'a'
    ).filter(
      (link) => link.textContent === 'View on-site hedgerows post intervention'
    )

    expect(interventionLink).toHaveLength(1)
    expect(interventionLink[0].getAttribute('href')).toBe(
      `/projects/${PROJECT_ID}/hedgerows-post-intervention`
    )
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
      url: `/projects/${PROJECT_ID}/project-summary`,
      auth
    })

    expect(statusCode).toBe(statusCodes.notFound)
  })

  test('returns bad gateway when the backend is unavailable', async () => {
    vi.mocked(wreck.get).mockRejectedValue(new Error('Connection refused'))

    const { statusCode } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/project-summary`,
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
      url: `/projects/${PROJECT_ID}/project-summary`,
      auth
    })

    expect(statusCode).toBe(statusCodes.badGateway)
  })

  test('uses safe display defaults for missing or malformed unit data', async () => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: {
        project: {
          baseline: {
            habitats: [{}],
            hedgerows: [{}],
            watercourses: [{}],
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
      url: `/projects/${PROJECT_ID}/project-summary`,
      auth
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('>Project</span>')
    expect(unitSummariesText(result).match(/N\/A/g)).toHaveLength(3)
    expect(result).not.toContain('-100.00%')
    expect(result).not.toContain('Not met')
    expect(result).not.toContain('-0.00 units')
    expect(result.match(/0.00 units/g)).toHaveLength(9)
  })

  test('keeps present zero-unit habitat categories and shows N/A without a status', async () => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: {
        project: {
          name: 'Area-only project',
          baseline: {
            habitats: [{}],
            hedgerows: [{}],
            watercourses: [{}],
            units: {
              habitatsTotal: 1,
              hedgerowsTotal: 0,
              watercoursesTotal: 0
            }
          }
        }
      }
    })

    const { result, statusCode } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/project-summary`,
      auth
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(unitSummariesText(result).match(/N\/A/g)).toHaveLength(2)
    expect(result.match(/-100.00%/g)).toHaveLength(1)
    expect(result.match(/Not met/g)).toHaveLength(1)
  })

  test.each([
    ['AC1: baseline-only project without hedgerows', 'hedgerows', false],
    ['AC2: baseline and PI project without hedgerows', 'hedgerows', true],
    ['AC3: baseline-only project without watercourses', 'watercourses', false],
    ['AC4: baseline and PI project without watercourses', 'watercourses', true]
  ])(
    'hides %s from the navigation and main page',
    async (_, habitatType, withPi) => {
      vi.mocked(wreck.get).mockResolvedValue({
        res: { statusCode: statusCodes.ok },
        payload: projectWithoutHabitatTypes([habitatType], withPi)
      })

      const { result, statusCode } = await server.inject({
        method: 'GET',
        url: `/projects/${PROJECT_ID}/project-summary`,
        auth
      })
      const document = parseHtml(result)
      const navigation = 'nav[aria-label="Project summary"]'
      const label = habitatType === 'hedgerows' ? 'Hedgerows' : 'Watercourses'

      expect(statusCode).toBe(statusCodes.ok)
      expect(text(document, navigation)).not.toContain(label)
      expect(all(document, `#${habitatType}-heading`)).toHaveLength(0)
      expect(all(document, '.app-unit-type-summary')).toHaveLength(2)
    }
  )

  test.each([
    ['baseline-only', false],
    ['baseline and PI', true]
  ])(
    'shows only area habitats for a %s project without either linear habitat type',
    async (_, withPi) => {
      vi.mocked(wreck.get).mockResolvedValue({
        res: { statusCode: statusCodes.ok },
        payload: projectWithoutHabitatTypes(
          ['hedgerows', 'watercourses'],
          withPi
        )
      })

      const { result, statusCode } = await server.inject({
        method: 'GET',
        url: `/projects/${PROJECT_ID}/project-summary`,
        auth
      })
      const document = parseHtml(result)
      const navigation = 'nav[aria-label="Project summary"]'
      const navigationText = text(document, navigation)

      expect(statusCode).toBe(statusCodes.ok)
      expect(all(document, `${navigation} li`)).toHaveLength(3)
      expect(navigationText).toContain('Area habitats')
      expect(navigationText).not.toContain('Hedgerows')
      expect(navigationText).not.toContain('Watercourses')
      expect(all(document, '.app-unit-type-summary')).toHaveLength(1)
      expect(all(document, '#area-habitats-heading')).toHaveLength(1)
    }
  )

  test.each(['hedgerows', 'watercourses'])(
    'renders the PI-only %s summary variant',
    async (habitatType) => {
      const createdOnlyProject = projectWithoutHabitatTypes(
        [habitatType],
        true,
        'baseline'
      )
      createdOnlyProject.project.postIntervention[habitatType][0] = {
        retentionCategory: 'Created'
      }
      const interventionUnits =
        createdOnlyProject.project.postIntervention.units
      interventionUnits[`${habitatType}Total`] = 1.987654321098765
      interventionUnits[`${habitatType}NetUnitChange`] = 1.987654321098765
      interventionUnits[`${habitatType}NetUnitChangePercentage`] = null
      vi.mocked(wreck.get).mockResolvedValue({
        res: { statusCode: statusCodes.ok },
        payload: createdOnlyProject
      })

      const { result, statusCode } = await server.inject({
        method: 'GET',
        url: `/projects/${PROJECT_ID}/project-summary`,
        auth
      })
      const document = parseHtml(result)
      const label = habitatType === 'hedgerows' ? 'Hedgerows' : 'Watercourses'
      const unitSummaries = all(document, `#${habitatType}-heading`).map(
        (heading) => heading.closest('section')
      )
      const [unitSummary] = unitSummaries
      const primaryTiles = all(
        unitSummary,
        '.app-unit-type-summary__primary .app-unit-type-summary__tile'
      )
      const secondaryTiles = all(
        unitSummary,
        '.app-unit-type-summary__secondary .app-unit-type-summary__tile'
      )
      const [percentageTile, tradingRulesTile] = primaryTiles
      const [baselineTile, postInterventionTile, netChangeTile] = secondaryTiles

      expect(statusCode).toBe(statusCodes.ok)
      expect(text(document, 'nav[aria-label="Project summary"]')).toContain(
        label
      )
      expect(unitSummaries).toHaveLength(1)

      expect(text(percentageTile, 'h3')).toBe(
        'Total on-site net percentage change'
      )
      expect(text(percentageTile, 'p')).toBe('Not applicable')
      expect(all(unitSummary, '.govuk-tag')).toHaveLength(0)

      expect(text(tradingRulesTile, 'h3')).toBe('Trading Rules')
      expect(text(tradingRulesTile, 'a')).toBe(
        `View ${habitatType} trading rules`
      )
      expect(tradingRulesTile.querySelector('a').getAttribute('href')).toBe(
        `/projects/${PROJECT_ID}/${habitatType}-trading-summary`
      )

      expect(text(baselineTile, 'h3')).toBe('On-site baseline')
      expect(text(baselineTile, 'p')).toBe('0.00 units')
      expect(baselineTile.textContent).not.toContain(
        `View on-site ${habitatType} baseline`
      )

      expect(text(postInterventionTile, 'h3')).toBe('On-site post intervention')
      expect(text(postInterventionTile, 'p.govuk-heading-l')).toBe('1.99 units')
      expect(text(postInterventionTile, 'a').trim()).toBe(
        `View on-site ${habitatType} post intervention`
      )
      expect(postInterventionTile.querySelector('a').getAttribute('href')).toBe(
        `/projects/${PROJECT_ID}/${habitatType}-post-intervention`
      )

      expect(text(netChangeTile, 'h3')).toBe('Total on-site net unit change')
      expect(text(netChangeTile, 'p')).toBe('1.99 units')
    }
  )

  test.each(['hedgerows', 'watercourses'])(
    'does not use the PI-only variant when baseline %s habitats total zero units',
    async (habitatType) => {
      const zeroUnitBaselineProject = structuredClone(
        projectWithPostIntervention
      )
      const baselineUnits = zeroUnitBaselineProject.project.baseline.units
      const interventionUnits =
        zeroUnitBaselineProject.project.postIntervention.units
      baselineUnits[`${habitatType}Total`] = 0
      interventionUnits[`${habitatType}NetUnitChange`] =
        interventionUnits[`${habitatType}Total`]
      interventionUnits[`${habitatType}NetUnitChangePercentage`] = null
      vi.mocked(wreck.get).mockResolvedValue({
        res: { statusCode: statusCodes.ok },
        payload: zeroUnitBaselineProject
      })

      const { result, statusCode } = await server.inject({
        method: 'GET',
        url: `/projects/${PROJECT_ID}/project-summary`,
        auth
      })
      const document = parseHtml(result)
      const unitSummary = document
        .querySelector(`#${habitatType}-heading`)
        .closest('section')
      const [baselineTile, postInterventionTile] = all(
        unitSummary,
        '.app-unit-type-summary__secondary .app-unit-type-summary__tile'
      )

      expect(statusCode).toBe(statusCodes.ok)
      expect(unitSummary.textContent).toContain('N/A')
      expect(unitSummary.textContent).not.toContain('Not applicable')
      expect(baselineTile.textContent).toContain(
        `View on-site ${habitatType} baseline`
      )
      expect(text(postInterventionTile, 'h3')).toBe('On-site post-intervention')

      expect(text(postInterventionTile, 'a').trim()).toBe(
        `View on-site ${habitatType} post intervention`
      )
      expect(postInterventionTile.querySelector('a').getAttribute('href')).toBe(
        `/projects/${PROJECT_ID}/${habitatType}-post-intervention`
      )
    }
  )

  test.each(['hedgerows', 'watercourses'])(
    'keeps %s visible when present in baseline but absent post-intervention',
    async (habitatType) => {
      const baselineOnlyHabitatProject = projectWithoutHabitatTypes(
        [habitatType],
        true,
        'postIntervention'
      )
      const interventionUnits =
        baselineOnlyHabitatProject.project.postIntervention.units
      interventionUnits[`${habitatType}NetUnitChange`] = -1
      interventionUnits[`${habitatType}NetUnitChangePercentage`] = -100
      vi.mocked(wreck.get).mockResolvedValue({
        res: { statusCode: statusCodes.ok },
        payload: baselineOnlyHabitatProject
      })

      const { result, statusCode } = await server.inject({
        method: 'GET',
        url: `/projects/${PROJECT_ID}/project-summary`,
        auth
      })
      const document = parseHtml(result)
      const label = habitatType === 'hedgerows' ? 'Hedgerows' : 'Watercourses'
      const unitSummaries = all(document, `#${habitatType}-heading`).map(
        (heading) => heading.closest('section')
      )
      const [unitSummary] = unitSummaries

      expect(statusCode).toBe(statusCodes.ok)
      expect(text(document, 'nav[aria-label="Project summary"]')).toContain(
        label
      )
      expect(unitSummaries).toHaveLength(1)
      expect(unitSummary.textContent).toContain('-100.00%')
      expect(unitSummary.textContent).toContain('1.00 units')
      expect(unitSummary.textContent).toContain('0.00 units')
      expect(unitSummary.textContent).toContain('-1.00 units')
      expect(text(unitSummary, '.govuk-tag--red')).toBe('Not met')
    }
  )

  test('renders post-intervention values and includes changed tree units in the area summary', async () => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: projectWithPostIntervention
    })

    const { result, statusCode } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/project-summary`,
      auth
    })
    const document = parseHtml(result)
    const sectionText = (headingId) =>
      document.querySelector(`#${headingId}`).closest('section').textContent
    const areaSummary = sectionText('area-habitats-heading')
    const hedgerowSummary = sectionText('hedgerows-heading')
    const watercourseSummary = sectionText('watercourses-heading')

    expect(statusCode).toBe(statusCodes.ok)
    expect(areaSummary).toContain('60.00%')
    expect(areaSummary).toContain('16.00 units')
    expect(areaSummary).toContain('6.00 units')
    expect(hedgerowSummary).toContain('50.00%')
    expect(hedgerowSummary).toContain('6.00 units')
    expect(hedgerowSummary).toContain('2.00 units')
    expect(watercourseSummary).toContain('-50.00%')
    expect(watercourseSummary).toContain('5.00 units')
    expect(watercourseSummary).toContain('-5.00 units')
    expect(all(document, '.govuk-tag--green')).toHaveLength(2)
    expect(text(document, '.govuk-tag--green')).toBe('MetMet')
    expect(all(document, '.govuk-tag--red')).toHaveLength(1)
    expect(text(document, '.govuk-tag--red')).toBe('Not met')
  })

  test('renders post-intervention headings and actions', async () => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: projectWithPostIntervention
    })

    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/project-summary`,
      auth
    })
    const document = parseHtml(result)
    const interventionHeadings = all(document, 'h3').filter((heading) =>
      heading.textContent.includes('On-site post-intervention')
    )
    const hedgerowsInterventionLink = all(document, 'a').filter(
      (link) =>
        link.textContent.trim() === 'View on-site hedgerows post intervention'
    )

    expect(interventionHeadings).toHaveLength(3)
    const areaInterventionLink = all(document, 'a').filter(
      (link) =>
        link.textContent.trim() === 'View on-site area post intervention'
    )
    expect(areaInterventionLink).toHaveLength(1)
    expect(areaInterventionLink[0].getAttribute('href')).toBe(
      `/projects/${PROJECT_ID}/area-post-intervention`
    )
    expect(result).not.toContain('View on-site post intervention')
    expect(result).toContain('View on-site watercourses post intervention')
    expect(all(document, 'a[href*="/upload-file?"]')).toHaveLength(1)
    const watercoursesPostInterventionLink = all(document, 'a').filter((link) =>
      link.textContent.includes('View on-site watercourses post intervention')
    )
    expect(watercoursesPostInterventionLink).toHaveLength(1)
    expect(watercoursesPostInterventionLink[0].getAttribute('href')).toBe(
      `/projects/${PROJECT_ID}/watercourses-post-intervention`
    )
    expect(hedgerowsInterventionLink).toHaveLength(1)
    expect(hedgerowsInterventionLink[0].getAttribute('href')).toBe(
      `/projects/${PROJECT_ID}/hedgerows-post-intervention`
    )
    expect(result).not.toContain('Upload on-site post intervention file')
    expect(
      all(document, 'a').filter(
        (link) => link.textContent.trim() === 'View on-site post intervention'
      )
    ).toHaveLength(0)
  })

  test('shows N/A for missing post-intervention unit values', async () => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: {
        project: {
          name: 'Incomplete post-intervention data',
          baseline: {
            habitats: [{}],
            hedgerows: [{}],
            watercourses: [{}],
            units: {
              habitatsTotal: 1,
              treesTotal: 0,
              hedgerowsTotal: 1,
              watercoursesTotal: 1
            }
          },
          postIntervention: {
            habitats: [{}],
            hedgerows: [{}],
            watercourses: [{}],
            units: {}
          }
        }
      }
    })

    const { result, statusCode } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/project-summary`,
      auth
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(unitSummariesText(result).match(/N\/A/g)).toHaveLength(9)
    expect(result).not.toContain('-0.00')
  })

  test('redirects to the upload chooser when the project has no baseline', async () => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: { project: { name: 'No baseline' } }
    })

    const { statusCode, headers } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/project-summary`,
      auth
    })

    expect(statusCode).toBe(statusCodes.redirect)
    expect(headers.location).toBe(
      `/projects/${PROJECT_ID}/upload-file?` +
        `returnUrl=%2Fprojects%2F${PROJECT_ID}%2Fproject-summary`
    )
  })

  test('rejects an invalid project id', async () => {
    const { statusCode } = await server.inject({
      method: 'GET',
      url: '/projects/not-a-uuid/project-summary',
      auth
    })

    expect(statusCode).toBe(statusCodes.badRequest)
    expect(wreck.get).not.toHaveBeenCalled()
  })

  test('requires authentication', async () => {
    const { statusCode, headers } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/project-summary`
    })

    expect(statusCode).toBe(statusCodes.redirect)
    expect(headers.location).toBe('/auth/forbidden')
  })

  test('requires an approved BNG completer role', async () => {
    const { statusCode, headers } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/project-summary`,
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

describe('project summary trading rules status', () => {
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

  const renderWith = async (payload) => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload
    })
    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/project-summary`,
      auth
    })
    return parseHtml(result)
  }

  const tradingRulesTiles = (document) =>
    all(document, '.app-unit-type-summary__tile').filter((tile) =>
      tile.textContent.includes('Trading Rules')
    )

  test('shows the backend verdict against every unit type', async () => {
    // Three unit types, three Trading Rules tiles, each with its own verdict.
    const document = await renderWith({
      ...projectWithPostIntervention,
      tradingRuleStatuses: {
        areaHabitats: { medium: 'Not met', low: 'Met', overall: 'Not met' },
        hedgerows: {
          medium: 'Met',
          low: 'Not met',
          veryLow: 'Met',
          overall: 'Not met'
        },
        watercourses: { medium: 'Met', low: 'Met', overall: 'Met' }
      }
    })

    const tiles = tradingRulesTiles(document)
    const tagOf = (tile) => tile.querySelector('.govuk-tag')
    expect(tiles).toHaveLength(3)
    expect(text(tiles[0], '.govuk-tag')).toBe('Not met')
    expect(tagOf(tiles[0]).classList.contains('govuk-tag--red')).toBe(true)
    expect(text(tiles[1], '.govuk-tag')).toBe('Not met')
    expect(tagOf(tiles[1]).classList.contains('govuk-tag--red')).toBe(true)
    expect(text(tiles[2], '.govuk-tag')).toBe('Met')
    expect(tagOf(tiles[2]).classList.contains('govuk-tag--green')).toBe(true)
  })

  // BMD-1247: trading-rules figures with nothing the trading summaries show.
  test('keeps the verdict, with no link, for each unit type with nothing to show', async () => {
    const payload = structuredClone(projectWithPostIntervention)
    const { tradingRules } = payload.project.postIntervention
    tradingRules.areaHabitats.habitatTypes = []
    tradingRules.hedgerows.habitatTypes[0].distinctiveness = 'High'
    tradingRules.watercourses.habitats = []
    const document = await renderWith({
      ...payload,
      tradingRuleStatuses: {
        areaHabitats: { overall: 'Met' },
        hedgerows: { overall: 'Met' },
        watercourses: { overall: 'Met' }
      }
    })

    const tiles = tradingRulesTiles(document)
    expect(tiles).toHaveLength(3)
    for (const tile of tiles) {
      expect(tile.textContent).toContain('View trading rules')
      expect(tile.textContent).not.toContain('Not applicable')
      expect(all(tile, 'a')).toHaveLength(0)
      expect(text(tile, '.govuk-tag').trim()).toBe('Met')
    }
  })

  test('shows no verdict where the backend gave none', async () => {
    const document = await renderWith(projectWithPostIntervention)

    expect(
      tradingRulesTiles(document).flatMap((tile) => all(tile, '.govuk-tag'))
    ).toHaveLength(0)
  })
})
