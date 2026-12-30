import { beforeEach, expect, test, vi } from 'vitest'
import { statusCodes } from '../common/constants.js'
import { wreck } from '../common/helpers/wreck-client.js'
import { BROAD_HABITAT_HEADER } from '../common/helpers/baseline-habitat-grid.js'
import { all, parseHtml, text } from './parse-html.js'

const PROJECT_ID = '11111111-1111-4111-8111-111111111111'
const auth = {
  strategy: 'session',
  credentials: {
    sub: 'test-user',
    email: 'test@example.com',
    roles: ['aaa-bbb:bng completer:3']
  }
}

const POPULATED_UNITS_TOTAL = 2
const EMPTY_UNITS_TOTAL = 0
// Ref, Status, Units, Size, Habitat type, Distinctiveness, Condition,
// Strategic significance, then Retained, Enhanced and Lost (BMD-1206).
const LINEAR_BASELINE_COLUMN_COUNT = 11
const UNIT_SUMMARY_TILE_COUNT = 5
const BODY_ROW_SELECTOR = 'tbody .govuk-table__row'
const EXPECTED_UNITS_DISPLAY = '0.80'
const EXPECTED_SIZE_DISPLAY = '1234.568km'
const EXPECTED_TOTAL_UNITS_DISPLAY = '2.00'
const EXPECTED_TOTAL_SIZE_DISPLAY = '1236.067891km'
const EXPECTED_ROUNDED_TOTAL_SIZE_DISPLAY = '1236.068km'
const PROJECT_NAME = 'Riverbank restoration'
const NAVIGATION_LABEL = 'Project summary'
const AREA_HABITATS_LABEL = 'Area habitats'
const BASELINE_LABEL = 'Baseline'
const ON_SITE_BASELINE_HEADING = 'On-site baseline'
const FORBIDDEN_PATH = '/auth/forbidden'

function pageUrl(path) {
  return `/projects/${PROJECT_ID}${path}`
}

function createLinearBaselineTestContext(spec) {
  const populatedProject = {
    project: {
      name: PROJECT_NAME,
      baseline: {
        units: { [spec.unitsTotalKey]: POPULATED_UNITS_TOTAL },
        [spec.habitatKey]: [spec.featureSecond, spec.featureFirst],
        [spec.otherHabitatKey]: [{ featureId: 'other-1' }]
      }
    }
  }

  beforeEach(() => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: populatedProject
    })
  })

  async function loadPage() {
    return spec.getServer().inject({
      method: 'GET',
      url: pageUrl(spec.path),
      auth
    })
  }

  return { ...spec, loadPage }
}

function registerPageSectionTests(ctx) {
  test('renders the heading, caption, results and details sections', async () => {
    const { result, statusCode } = await ctx.loadPage()

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain(PROJECT_NAME)
    expect(result).toContain(
      `<h1 class="govuk-heading-xl govuk-!-margin-bottom-0">${ctx.pageHeading}</h1>`
    )
    expect(result).toContain(
      `<h2 class="govuk-heading-m">${ctx.resultsHeading}</h2>`
    )
    expect(result).toContain(
      `<h2 class="govuk-heading-m">${ctx.detailsHeading}</h2>`
    )
  })

  test('renders the upload action with a return URL back to this page', async () => {
    const { result } = await ctx.loadPage()
    const href =
      `/projects/${PROJECT_ID}/upload-file?` +
      `returnUrl=%2Fprojects%2F${PROJECT_ID}%2F${ctx.path.replace(/^\//, '')}`

    expect(result).toContain(`href="${href}"`)
  })
}

function registerSummaryTileTests(ctx) {
  test('renders five tiles without a baseline action below the units', async () => {
    const { result } = await ctx.loadPage()
    const document = parseHtml(result)
    const summary = all(document, '.app-unit-type-summary')
    const tiles = all(
      document,
      '.app-unit-type-summary .app-unit-type-summary__tile'
    )
    const baselineTile = tiles.filter(
      (tile) =>
        tile.querySelector('h3')?.textContent === ON_SITE_BASELINE_HEADING
    )

    expect(summary).toHaveLength(1)
    expect(
      all(document, `#${ctx.unitLabel.toLowerCase()}-heading`)
    ).toHaveLength(0)
    expect(tiles).toHaveLength(UNIT_SUMMARY_TILE_COUNT)
    expect(baselineTile).toHaveLength(1)
    expect(baselineTile.flatMap((tile) => all(tile, 'p'))).toHaveLength(1)
    expect(baselineTile.map((tile) => tile.textContent).join('')).not.toContain(
      'View on-site'
    )
  })
}

function registerGridTests(ctx) {
  test('orders rows by ref and links refs with featureId and this page', async () => {
    const { result } = await ctx.loadPage()
    const document = parseHtml(result)
    const refs = all(document, BODY_ROW_SELECTOR).map(
      (row) => row.querySelector('a').textContent
    )

    expect(refs).toEqual([ctx.featureFirst.ref, ctx.featureSecond.ref])
    expect(document.querySelector('tbody a').getAttribute('href')).toBe(
      `/baseline-habitat-details?featureId=${ctx.featureFirst.featureId}&projectId=${PROJECT_ID}&returnUrl=${encodeURIComponent(ctx.baselinePath)}`
    )
  })

  test('renders size in kilometres, units to 2 d.p. and a 10-sig-fig total', async () => {
    const { result } = await ctx.loadPage()
    const document = parseHtml(result)
    const firstRow = all(document, BODY_ROW_SELECTOR)[0].textContent
    const footer = text(document, 'tfoot')

    expect(firstRow).toContain(EXPECTED_UNITS_DISPLAY)
    expect(firstRow).toContain(EXPECTED_SIZE_DISPLAY)
    expect(firstRow).toContain(ctx.featureFirst.type)
    expect(firstRow).toContain('Low (1)')
    expect(footer).toContain('Total')
    expect(footer).toContain(EXPECTED_TOTAL_UNITS_DISPLAY)
    expect(footer).toContain(EXPECTED_TOTAL_SIZE_DISPLAY)
    expect(footer).not.toContain(EXPECTED_ROUNDED_TOTAL_SIZE_DISPLAY)
  })

  test('keeps the header, habitat rows and totals row the same width', async () => {
    const { result } = await ctx.loadPage()
    const document = parseHtml(result)
    const headerCount = all(document, 'thead th').length

    expect(headerCount).toBe(LINEAR_BASELINE_COLUMN_COUNT)
    expect(all(document, 'tfoot td')).toHaveLength(headerCount)
  })

  test('loads every column as unsorted', async () => {
    const { result } = await ctx.loadPage()
    const document = parseHtml(result)

    expect(
      all(document, 'table').some((table) =>
        table.classList.contains('app-habitat-details-table')
      )
    ).toBe(true)
    expect(all(document, 'th[aria-sort="none"]')).toHaveLength(
      LINEAR_BASELINE_COLUMN_COUNT
    )
    expect(text(document, 'thead th')).not.toContain(BROAD_HABITAT_HEADER)
    expect(
      document.querySelector('.moj-scrollable-pane').getAttribute('aria-label')
    ).toBe(ctx.detailsHeading)
  })
}

function registerStatusColumnTest(ctx) {
  test("shows each row's status as a tag after Ref (BMD-1101)", async () => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: {
        project: {
          name: PROJECT_NAME,
          baseline: {
            units: { [ctx.unitsTotalKey]: POPULATED_UNITS_TOTAL },
            [ctx.habitatKey]: [
              { ...ctx.featureFirst, status: 'Incomplete' },
              { ...ctx.featureSecond, status: 'Complete' }
            ]
          }
        }
      }
    })

    const { result } = await ctx.loadPage()
    const document = parseHtml(result)
    const statusCells = all(document, BODY_ROW_SELECTOR).map(
      (row) => all(row, 'td')[1]
    )

    expect(all(document, 'thead th')[1].textContent).toBe('Status')
    expect(text(statusCells[0], 'strong.govuk-tag--blue')).toBe('Incomplete')
    expect(text(statusCells[1], 'strong.govuk-tag--grey')).toBe('Complete')
    expect(all(document, 'tfoot td')[1].textContent).toBe('')
  })
}

function registerNavigationTests(ctx) {
  test('marks Baseline as current under this unit type and keeps the parent linked', async () => {
    const { result } = await ctx.loadPage()
    const document = parseHtml(result)
    const navigation = `nav[aria-label="${NAVIGATION_LABEL}"]`
    const links = all(document, `${navigation} a`)
    const baselineLinks = links.filter(
      (link) => link.textContent === BASELINE_LABEL
    )

    expect(text(document, `${navigation} [aria-current="page"]`)).toBe(
      BASELINE_LABEL
    )
    expect(
      links
        .find((link) => link.textContent === ctx.unitLabel)
        .getAttribute('href')
    ).toBe(`/projects/${PROJECT_ID}${ctx.summaryPath}`)
    expect(
      links
        .find((link) => link.textContent === AREA_HABITATS_LABEL)
        .getAttribute('href')
    ).toBe(`/projects/${PROJECT_ID}/area-summary`)
    expect(baselineLinks).toHaveLength(0)
    const children = all(
      document,
      `${navigation} .app-project-navigation__child`
    )
    expect(children).toHaveLength(1)
    expect(children[0].textContent.trim()).toBe(BASELINE_LABEL)
    expect(text(document, navigation)).not.toContain('Post intervention')
    expect(text(document, navigation)).toContain(ctx.otherLabel)
  })
}

function registerEmptyGridTest(ctx) {
  test('renders an empty grid when this unit type has no rows', async () => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: {
        project: {
          name: 'Empty linear baseline',
          baseline: { units: { [ctx.unitsTotalKey]: EMPTY_UNITS_TOTAL } }
        }
      }
    })

    const { result, statusCode } = await ctx.loadPage()
    const document = parseHtml(result)

    expect(statusCode).toBe(statusCodes.ok)
    expect(all(document, BODY_ROW_SELECTOR)).toHaveLength(0)
    expect(all(document, 'thead th')).toHaveLength(LINEAR_BASELINE_COLUMN_COUNT)
    expect(all(document, 'tfoot td')).toHaveLength(LINEAR_BASELINE_COLUMN_COUNT)
  })
}

function registerAccessControlTests(ctx) {
  test('requires authentication', async () => {
    const { statusCode, headers } = await ctx.getServer().inject({
      method: 'GET',
      url: pageUrl(ctx.path)
    })

    expect(statusCode).toBe(statusCodes.redirect)
    expect(headers.location).toBe(FORBIDDEN_PATH)
  })

  test('requires an approved BNG completer role', async () => {
    const { statusCode, headers } = await ctx.getServer().inject({
      method: 'GET',
      url: pageUrl(ctx.path),
      auth: {
        strategy: 'session',
        credentials: { ...auth.credentials, roles: [] }
      }
    })

    expect(statusCode).toBe(statusCodes.redirect)
    expect(headers.location).toBe(FORBIDDEN_PATH)
    expect(wreck.get).not.toHaveBeenCalled()
  })

  test('redirects a project without baseline data to the project summary', async () => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: { project: { name: 'No baseline' } }
    })

    const { statusCode, headers } = await ctx.getServer().inject({
      method: 'GET',
      url: pageUrl(ctx.path),
      auth
    })

    expect(statusCode).toBe(statusCodes.redirect)
    expect(headers.location).toBe(`/projects/${PROJECT_ID}/project-summary`)
  })

  test('rejects an invalid project id', async () => {
    const { statusCode } = await ctx.getServer().inject({
      method: 'GET',
      url: `/projects/not-a-uuid${ctx.path}`,
      auth
    })

    expect(statusCode).toBe(statusCodes.badRequest)
    expect(wreck.get).not.toHaveBeenCalled()
  })
}

const OUTCOME_HEADINGS = ['Retained', 'Enhanced', 'Lost']
const NO_OUTCOME_TEXT = 'No data'

/** The Retained, Enhanced and Lost cells of a row, header or totals row. */
function outcomeCells(cells) {
  return cells.slice(-OUTCOME_HEADINGS.length)
}

/**
 * A project whose post-intervention habitats retain and enhance part
 * of the first baseline habitat, as the backend saves it on import.
 */
function projectWithOutcomes(ctx) {
  return {
    project: {
      name: PROJECT_NAME,
      baseline: {
        units: { [ctx.unitsTotalKey]: POPULATED_UNITS_TOTAL },
        [ctx.habitatKey]: [ctx.featureSecond, ctx.featureFirst]
      },
      postIntervention: {
        units: {},
        [ctx.habitatKey]: [],
        baselineOutcomes: [
          {
            layer: ctx.habitatKey,
            featureId: ctx.featureFirst.featureId,
            retained: { sizeMetres: 600, units: 0.4 },
            enhanced: { sizeMetres: 250.5, units: 0.16789 },
            lost: { sizeMetres: 0, units: 0 }
          }
        ]
      }
    }
  }
}

function registerOutcomeColumnTests(ctx) {
  // BMD-1206 AC2/AC3: what the post-intervention habitats retain, enhance
  // and lose of each baseline habitat.
  test('shows Retained, Enhanced and Lost to the right of the grid, each as units and kilometres, with no totals (BMD-1206)', async () => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: projectWithOutcomes(ctx)
    })

    const { result } = await ctx.loadPage()
    const document = parseHtml(result)
    const headings = all(document, 'thead th').map((th) => th.textContent)
    const [first, second] = all(document, BODY_ROW_SELECTOR).map((row) =>
      outcomeCells(all(row, 'td'))
    )

    expect(headings.slice(-OUTCOME_HEADINGS.length)).toEqual(OUTCOME_HEADINGS)
    expect(headings.indexOf('Strategic significance')).toBe(
      headings.length - OUTCOME_HEADINGS.length - 1
    )
    expect(first.map((cell) => cell.textContent)).toEqual([
      '0.40 (0.6km)',
      '0.17 (0.2505km)',
      '0.00 (0.00km)'
    ])
    // Sorted by the units, as the Units column is (AC5).
    expect(first.map((cell) => cell.dataset.sortValue)).toEqual([
      '0.4',
      '0.16789',
      '0'
    ])
    expect(
      first.every((cell) =>
        cell.classList.contains('govuk-table__cell--numeric')
      )
    ).toBe(true)
    // A habitat with no saved figures.
    expect(second.map((cell) => cell.textContent)).toEqual([
      NO_OUTCOME_TEXT,
      NO_OUTCOME_TEXT,
      NO_OUTCOME_TEXT
    ])
    expect(
      outcomeCells(all(document, 'tfoot td')).map((cell) => cell.textContent)
    ).toEqual(['', '', ''])
  })

  test('shows No data in every Retained, Enhanced and Lost cell of a baseline-only project (BMD-1206 AC4)', async () => {
    const { result } = await ctx.loadPage()
    const document = parseHtml(result)
    const cells = all(document, BODY_ROW_SELECTOR).flatMap((row) =>
      outcomeCells(all(row, 'td'))
    )

    expect(
      all(document, 'thead th')
        .slice(-OUTCOME_HEADINGS.length)
        .map((th) => th.textContent)
        .join('')
    ).toBe(OUTCOME_HEADINGS.join(''))
    expect(cells).toHaveLength(2 * OUTCOME_HEADINGS.length)
    expect(cells.map((cell) => cell.textContent)).toEqual(
      Array.from({ length: cells.length }, () => NO_OUTCOME_TEXT)
    )
    // Right-aligned under their headings, as the figures are.
    expect(
      cells.every((cell) =>
        cell.classList.contains('govuk-table__cell--numeric')
      )
    ).toBe(true)
    expect(
      outcomeCells(all(document, 'tfoot td')).map((cell) => cell.textContent)
    ).toEqual(['', '', ''])
  })
}

function registerLinearBaselinePageTests(spec) {
  const ctx = createLinearBaselineTestContext(spec)

  registerPageSectionTests(ctx)
  registerSummaryTileTests(ctx)
  registerGridTests(ctx)
  registerStatusColumnTest(ctx)
  registerOutcomeColumnTests(ctx)
  registerNavigationTests(ctx)
  registerEmptyGridTest(ctx)
  registerAccessControlTests(ctx)
}

export { PROJECT_ID, auth, registerLinearBaselinePageTests }
