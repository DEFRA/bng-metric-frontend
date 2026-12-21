import { createServer } from '../server.js'
import { load } from 'cheerio'
import { statusCodes } from '../common/constants.js'
import { wreck } from '../common/helpers/wreck-client.js'
import {
  TYPED_AREA_HABITAT,
  TYPED_HEDGEROW,
  TYPED_WATERCOURSE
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
      habitats: [TYPED_AREA_HABITAT],
      hedgerows: [TYPED_HEDGEROW],
      watercourses: [TYPED_WATERCOURSE],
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
  return load(html)('.app-unit-type-summary').text()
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
    function siteDetailsTiles($) {
      return $('.app-site-details__tile')
        .map((_, tile) => ({
          label: $(tile).find('h3').text().trim(),
          value: $(tile).find('p').text().trim()
        }))
        .get()
    }

    async function loadSummary() {
      const { result } = await server.inject({
        method: 'GET',
        url: `/projects/${PROJECT_ID}/project-summary`,
        auth
      })
      return load(result)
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

      const $ = await loadSummary()

      expect($('.app-site-details h2').text()).toBe('Site details')
      expect($('.app-site-details h2 a')).toHaveLength(0)
      expect(siteDetailsTiles($)).toEqual([
        { label: 'Biodiversity Net Gain target percentage', value: '10%' },
        { label: 'Red line boundary area', value: '1.23ha' }
      ])
      expect(
        $('main h2')
          .map((_, heading) => $(heading).text().trim())
          .get()
      ).toEqual(['Area habitats', 'Hedgerows', 'Watercourses', 'Site details'])
    })

    test('shows N/A for the area when the baseline has no stored sizes', async () => {
      const $ = await loadSummary()

      expect(siteDetailsTiles($)).toEqual([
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
    const $ = load(result)
    expect($('[data-testid="site-report-link"]')).toHaveLength(0)
    expect(
      $('nav a').filter((_, el) => $(el).text().trim() === 'Reports')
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

    const $ = load(result)
    const actions = $('[data-testid="project-actions"]')
    expect(actions.find('caption').text().trim()).toBe('Actions')
    expect(
      actions
        .find('thead th')
        .map((_, el) => $(el).text().trim())
        .get()
    ).toEqual(['Description', 'Link'])
    // The download row is always the last one (BMD-1111 AC2).
    const downloadRow = actions.find('tbody tr').last()
    expect(downloadRow.children().first().text().trim()).toBe(
      'Download metric calculation spreadsheet'
    )
    const xlsm = $('[data-testid="metric-xlsm-link"]')
    const xlsx = $('[data-testid="metric-xlsx-link"]')
    expect(xlsm.attr('href')).toBe(`/projects/${PROJECT_ID}/metric.xlsm`)
    expect(xlsx.attr('href')).toBe(`/projects/${PROJECT_ID}/metric.xlsx`)
    expect(xlsm.text()).toContain('Macro enabled (.xlsm)')
    expect(xlsx.text()).toContain('Macro disabled (.xlsx)')
    // The browser saves on content-disposition; a download attribute would
    // turn an error page into a failed download.
    expect(xlsm.attr('download')).toBeUndefined()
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
      const $ = load(result)
      return $('[data-testid="project-actions"] tbody tr')
        .map((_, row) => {
          const cells = $(row).children()
          const link = cells.eq(1).find('a').first()
          return {
            description: cells.eq(0).text().trim(),
            linkText: link.text().trim(),
            href: link.attr('href')
          }
        })
        .get()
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
      const $ = load(result)

      expect($('[data-testid="project-actions"] caption').text().trim()).toBe(
        'Actions'
      )
      // Every row, in order: the flags row, then the download row, and no
      // other action.
      expect(
        $('[data-testid="project-actions"] tbody tr')
          .map((_, row) => $(row).children().first().text().trim())
          .get()
      ).toEqual([
        '3 flags to review',
        'Download metric calculation spreadsheet'
      ])
      const link = $('[data-testid="action-flags"]')
      expect(link.text().trim()).toBe('View flags')
      expect(link.attr('href')).toBe(`/projects/${PROJECT_ID}/flags`)
      expect(link.attr('target')).toBeUndefined()
      expect(
        $('nav[aria-label="Project summary"] li')
          .map((_, el) => $(el).text().trim())
          .get()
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

    const $ = load(result)
    const navigation = $('nav[aria-label="Project summary"]')

    expect(navigation).toHaveLength(1)
    expect(navigation.find('li')).toHaveLength(5)
    expect(navigation.find('[aria-current="page"]').text()).toBe('Summary')
    expect(
      navigation
        .find('a')
        .map((_, link) => ({
          text: $(link).text(),
          href: $(link).attr('href')
        }))
        .get()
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
    const baselinePage = load(baselineResponse.result)
    const baselineArea = baselinePage('#area-habitats-heading').closest(
      'section'
    )

    expect(
      baselineArea
        .find('a')
        .filter(
          (_, link) => baselinePage(link).text() === 'View area trading rules'
        )
    ).toHaveLength(0)

    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: projectWithPostIntervention
    })
    const piResponse = await server.inject({ method: 'GET', url, auth })
    const $ = load(piResponse.result)
    const area = $('#area-habitats-heading').closest('section')
    const tradingLink = area
      .find('a')
      .filter((_, link) => $(link).text() === 'View area trading rules')

    expect(tradingLink).toHaveLength(1)
    expect(tradingLink.attr('href')).toBe(
      `/projects/${PROJECT_ID}/area-trading-summary`
    )
    expect($('#hedgerows-heading').closest('section').text()).not.toContain(
      'View area trading rules'
    )
  })

  test('links each unit-type tile title to its summary page', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/project-summary`,
      auth
    })

    const $ = load(result)
    const areaHeadingLink = $('#area-habitats-heading a')
    const hedgerowsHeadingLink = $('#hedgerows-heading a')
    const watercoursesHeadingLink = $('#watercourses-heading a')

    expect(areaHeadingLink).toHaveLength(1)
    expect(areaHeadingLink.attr('href')).toBe(
      `/projects/${PROJECT_ID}/area-summary`
    )
    expect(areaHeadingLink.text().trim()).toBe('Area habitats')
    expect(hedgerowsHeadingLink).toHaveLength(1)
    expect(hedgerowsHeadingLink.attr('href')).toBe(
      `/projects/${PROJECT_ID}/hedgerows-summary`
    )
    expect(hedgerowsHeadingLink.text().trim()).toBe('Hedgerows')
    expect(watercoursesHeadingLink).toHaveLength(1)
    expect(watercoursesHeadingLink.attr('href')).toBe(
      `/projects/${PROJECT_ID}/watercourses-summary`
    )
    expect(watercoursesHeadingLink.text().trim()).toBe('Watercourses')
  })

  test('links the Area habitats baseline action to the area baseline page', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/project-summary`,
      auth
    })

    const $ = load(result)
    const areaSummary = $('#area-habitats-heading').closest('section')
    const baselineLink = areaSummary
      .find('a')
      .filter((_, link) => $(link).text() === 'View on-site area baseline')

    expect(baselineLink).toHaveLength(1)
    expect(baselineLink.attr('href')).toBe(
      `/projects/${PROJECT_ID}/area-baseline`
    )
    const hedgerowsBaselineLink = $('#hedgerows-heading')
      .closest('section')
      .find('a')
      .filter((_, link) => $(link).text() === 'View on-site hedgerows baseline')

    expect(hedgerowsBaselineLink).toHaveLength(1)
    expect(hedgerowsBaselineLink.attr('href')).toBe(
      `/projects/${PROJECT_ID}/hedgerows-baseline`
    )
    const watercoursesBaselineLink = $('#watercourses-heading')
      .closest('section')
      .find('a')
      .filter(
        (_, link) => $(link).text() === 'View on-site watercourses baseline'
      )

    expect(watercoursesBaselineLink).toHaveLength(1)
    expect(watercoursesBaselineLink.attr('href')).toBe(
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

    const $ = load(result)
    const interventionLink = $('#hedgerows-heading')
      .closest('section')
      .find('a')
      .filter(
        (_, link) =>
          $(link).text() === 'View on-site hedgerows post intervention'
      )

    expect(interventionLink).toHaveLength(1)
    expect(interventionLink.attr('href')).toBe(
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
      const $ = load(result)
      const navigation = $('nav[aria-label="Project summary"]')
      const label = habitatType === 'hedgerows' ? 'Hedgerows' : 'Watercourses'

      expect(statusCode).toBe(statusCodes.ok)
      expect(navigation.text()).not.toContain(label)
      expect($(`#${habitatType}-heading`)).toHaveLength(0)
      expect($('.app-unit-type-summary')).toHaveLength(2)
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
      const $ = load(result)
      const navigation = $('nav[aria-label="Project summary"]')

      expect(statusCode).toBe(statusCodes.ok)
      expect(navigation.find('li')).toHaveLength(3)
      expect(navigation.text()).toContain('Area habitats')
      expect(navigation.text()).not.toContain('Hedgerows')
      expect(navigation.text()).not.toContain('Watercourses')
      expect($('.app-unit-type-summary')).toHaveLength(1)
      expect($('#area-habitats-heading')).toHaveLength(1)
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
      const $ = load(result)
      const label = habitatType === 'hedgerows' ? 'Hedgerows' : 'Watercourses'
      const unitSummary = $(`#${habitatType}-heading`).closest('section')
      const primaryTiles = unitSummary.find(
        '.app-unit-type-summary__primary .app-unit-type-summary__tile'
      )
      const secondaryTiles = unitSummary.find(
        '.app-unit-type-summary__secondary .app-unit-type-summary__tile'
      )
      const percentageTile = primaryTiles.eq(0)
      const tradingRulesTile = primaryTiles.eq(1)
      const baselineTile = secondaryTiles.eq(0)
      const postInterventionTile = secondaryTiles.eq(1)
      const netChangeTile = secondaryTiles.eq(2)
      const interventionLink = postInterventionTile.find('a')

      expect(statusCode).toBe(statusCodes.ok)
      expect($('nav[aria-label="Project summary"]').text()).toContain(label)
      expect(unitSummary).toHaveLength(1)

      expect(percentageTile.find('h3').text()).toBe(
        'Total on-site net percentage change'
      )
      expect(percentageTile.find('p').text()).toBe('Not applicable')
      expect(unitSummary.find('.govuk-tag')).toHaveLength(0)

      // BMD-1247: no baseline habitat for the trading summary to group.
      expect(tradingRulesTile.find('h3').text()).toBe('Trading Rules')
      expect(tradingRulesTile.find('p').text().trim()).toBe('Not applicable')
      expect(tradingRulesTile.find('a')).toHaveLength(0)

      expect(baselineTile.find('h3').text()).toBe('On-site baseline')
      expect(baselineTile.find('p').text()).toBe('0.00 units')
      expect(baselineTile.text()).not.toContain(
        `View on-site ${habitatType} baseline`
      )

      expect(postInterventionTile.find('h3').text()).toBe(
        'On-site post intervention'
      )
      expect(postInterventionTile.find('p.govuk-heading-l').text()).toBe(
        '1.99 units'
      )
      expect(interventionLink.text().trim()).toBe(
        `View on-site ${habitatType} post intervention`
      )
      expect(interventionLink.attr('href')).toBe(
        `/projects/${PROJECT_ID}/${habitatType}-post-intervention`
      )

      expect(netChangeTile.find('h3').text()).toBe(
        'Total on-site net unit change'
      )
      expect(netChangeTile.find('p').text()).toBe('1.99 units')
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
      const $ = load(result)
      const unitSummary = $(`#${habitatType}-heading`).closest('section')
      const baselineTile = unitSummary
        .find('.app-unit-type-summary__secondary .app-unit-type-summary__tile')
        .eq(0)
      const postInterventionTile = unitSummary
        .find('.app-unit-type-summary__secondary .app-unit-type-summary__tile')
        .eq(1)

      expect(statusCode).toBe(statusCodes.ok)
      expect(unitSummary.text()).toContain('N/A')
      expect(unitSummary.text()).not.toContain('Not applicable')
      expect(baselineTile.text()).toContain(
        `View on-site ${habitatType} baseline`
      )
      expect(postInterventionTile.find('h3').text()).toBe(
        'On-site post-intervention'
      )
      const interventionLink = postInterventionTile.find('a')

      expect(interventionLink.text().trim()).toBe(
        `View on-site ${habitatType} post intervention`
      )
      expect(interventionLink.attr('href')).toBe(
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
      const $ = load(result)
      const label = habitatType === 'hedgerows' ? 'Hedgerows' : 'Watercourses'
      const unitSummary = $(`#${habitatType}-heading`).closest('section')

      expect(statusCode).toBe(statusCodes.ok)
      expect($('nav[aria-label="Project summary"]').text()).toContain(label)
      expect(unitSummary).toHaveLength(1)
      expect(unitSummary.text()).toContain('-100.00%')
      expect(unitSummary.text()).toContain('1.00 units')
      expect(unitSummary.text()).toContain('0.00 units')
      expect(unitSummary.text()).toContain('-1.00 units')
      expect(unitSummary.find('.govuk-tag--red').text()).toBe('Not met')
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
    const $ = load(result)
    const areaSummary = $('#area-habitats-heading').closest('section')
    const hedgerowSummary = $('#hedgerows-heading').closest('section')
    const watercourseSummary = $('#watercourses-heading').closest('section')

    expect(statusCode).toBe(statusCodes.ok)
    expect(areaSummary.text()).toContain('60.00%')
    expect(areaSummary.text()).toContain('16.00 units')
    expect(areaSummary.text()).toContain('6.00 units')
    expect(hedgerowSummary.text()).toContain('50.00%')
    expect(hedgerowSummary.text()).toContain('6.00 units')
    expect(hedgerowSummary.text()).toContain('2.00 units')
    expect(watercourseSummary.text()).toContain('-50.00%')
    expect(watercourseSummary.text()).toContain('5.00 units')
    expect(watercourseSummary.text()).toContain('-5.00 units')
    expect($('.govuk-tag--green')).toHaveLength(2)
    expect($('.govuk-tag--green').text()).toBe('MetMet')
    expect($('.govuk-tag--red')).toHaveLength(1)
    expect($('.govuk-tag--red').text()).toBe('Not met')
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
    const $ = load(result)
    const interventionHeadings = $('h3').filter((_, heading) =>
      $(heading).text().includes('On-site post-intervention')
    )
    const hedgerowsInterventionLink = $('a').filter(
      (_, link) =>
        $(link).text().trim() === 'View on-site hedgerows post intervention'
    )

    expect(interventionHeadings).toHaveLength(3)
    const areaInterventionLink = $('a').filter(
      (_, link) =>
        $(link).text().trim() === 'View on-site area post intervention'
    )
    expect(areaInterventionLink).toHaveLength(1)
    expect(areaInterventionLink.attr('href')).toBe(
      `/projects/${PROJECT_ID}/area-post-intervention`
    )
    expect(result).not.toContain('View on-site post intervention')
    expect(result).toContain('View on-site watercourses post intervention')
    expect($('a[href*="/upload-file?"]')).toHaveLength(1)
    const watercoursesPostInterventionLink = $('a').filter((_, link) =>
      $(link).text().includes('View on-site watercourses post intervention')
    )
    expect(watercoursesPostInterventionLink).toHaveLength(1)
    expect(watercoursesPostInterventionLink.attr('href')).toBe(
      `/projects/${PROJECT_ID}/watercourses-post-intervention`
    )
    expect(hedgerowsInterventionLink).toHaveLength(1)
    expect(hedgerowsInterventionLink.attr('href')).toBe(
      `/projects/${PROJECT_ID}/hedgerows-post-intervention`
    )
    expect(result).not.toContain('Upload on-site post intervention file')
    expect(
      $('a').filter(
        (_, link) => $(link).text().trim() === 'View on-site post intervention'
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
    return load(result)
  }

  const tradingRulesTiles = ($) =>
    $('.app-unit-type-summary__tile').filter((_, tile) =>
      $(tile).text().includes('Trading Rules')
    )

  test('shows the backend verdict against every unit type', async () => {
    // Three unit types, three Trading Rules tiles, each with its own verdict.
    const $ = await renderWith({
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

    const tiles = tradingRulesTiles($)
    expect(tiles).toHaveLength(3)
    expect(tiles.eq(0).find('.govuk-tag').text()).toBe('Not met')
    expect(tiles.eq(0).find('.govuk-tag').hasClass('govuk-tag--red')).toBe(true)
    expect(tiles.eq(1).find('.govuk-tag').text()).toBe('Not met')
    expect(tiles.eq(1).find('.govuk-tag').hasClass('govuk-tag--red')).toBe(true)
    expect(tiles.eq(2).find('.govuk-tag').text()).toBe('Met')
    expect(tiles.eq(2).find('.govuk-tag').hasClass('govuk-tag--green')).toBe(
      true
    )
  })

  // BMD-1247: a baseline with nothing the trading summaries could group.
  test('says Not applicable, with no verdict or link, for each unit type with nothing to group', async () => {
    const payload = structuredClone(projectWithPostIntervention)
    payload.project.baseline.habitats = [
      { ...TYPED_AREA_HABITAT, distinctiveness: 'V.Low' }
    ]
    payload.project.baseline.hedgerows = [{ ...TYPED_HEDGEROW, type: null }]
    payload.project.baseline.watercourses = [
      { ...TYPED_WATERCOURSE, type: null }
    ]
    const $ = await renderWith({
      ...payload,
      tradingRuleStatuses: {
        areaHabitats: { overall: 'Met' },
        hedgerows: { overall: 'Met' },
        watercourses: { overall: 'Met' }
      }
    })

    const tiles = tradingRulesTiles($)
    expect(tiles).toHaveLength(3)
    tiles.each((_, tile) => {
      expect($(tile).text()).toContain('Not applicable')
      expect($(tile).find('a')).toHaveLength(0)
      expect($(tile).find('.govuk-tag')).toHaveLength(0)
    })
  })

  test('shows no verdict where the backend gave none', async () => {
    const $ = await renderWith(projectWithPostIntervention)

    expect(tradingRulesTiles($).find('.govuk-tag')).toHaveLength(0)
  })
})
