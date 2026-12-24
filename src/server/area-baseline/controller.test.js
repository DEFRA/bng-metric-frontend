import { createServer } from '../server.js'
import { load } from 'cheerio'
import { DEFAULT_PROJECT_NAME, statusCodes } from '../common/constants.js'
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
// The page the habitat links name in returnUrl, for the details page's Back
// and Cancel.
const AREA_BASELINE_RETURN = encodeURIComponent(
  `/projects/${PROJECT_ID}/area-baseline`
)
const auth = {
  strategy: 'session',
  credentials: {
    sub: 'test-user',
    email: 'test@example.com',
    roles: ['aaa-bbb:bng completer:3']
  }
}

const habitatP2 = {
  featureId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  ref: 'P-2',
  type: 'Modified grassland',
  broadType: 'Grassland',
  condition: 'Moderate',
  conditionScore: 2,
  distinctiveness: 'Low',
  distinctivenessScore: 2,
  units: 1,
  sizeSquareMetres: 20000
}

const habitatP1 = {
  featureId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  ref: 'P-1',
  type: 'Lowland meadows',
  broadType: 'Grassland',
  condition: 'Good',
  conditionScore: 3,
  distinctiveness: 'V.High',
  distinctivenessScore: 8,
  units: 24,
  sizeSquareMetres: 10000,
  strategicSignificance: 'High'
}

const treeT1 = {
  featureId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  ref: 'T-1',
  type: 'Urban tree',
  broadType: 'Individual trees',
  condition: 'Good',
  conditionScore: 3,
  distinctiveness: 'Medium',
  distinctivenessScore: 4,
  units: 0.2,
  sizeSquareMetres: 163
}

const projectWithHabitats = {
  project: {
    name: 'Riverbank restoration',
    baseline: {
      units: {
        habitatsTotal: 24,
        treesTotal: 0.2
      },
      habitats: [habitatP2, habitatP1],
      trees: [treeT1],
      hedgerows: [{ featureId: 'h-1' }]
    }
  }
}

describe('area baseline', () => {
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
      payload: projectWithHabitats
    })
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  test('renders the heading, caption, results and details sections', async () => {
    const { result, statusCode } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/area-baseline`,
      auth
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('Riverbank restoration')
    expect(result).toContain(
      '<h1 class="govuk-heading-xl govuk-!-margin-bottom-0">Baseline for area habitats</h1>'
    )
    expect(result).toContain(
      '<h2 class="govuk-heading-m">Area habitat results</h2>'
    )
    expect(result).toContain(
      '<h2 class="govuk-heading-m">Area habitat details</h2>'
    )
  })

  test('renders the upload action with a return URL back to this page', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/area-baseline`,
      auth
    })
    const href =
      `/projects/${PROJECT_ID}/upload-file?` +
      `returnUrl=%2Fprojects%2F${PROJECT_ID}%2Farea-baseline`

    expect(result).toContain(`href="${href}"`)
  })

  test('renders five area habitat tiles without a baseline action below the units', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/area-baseline`,
      auth
    })

    const $ = load(result)
    const summary = $('.app-unit-type-summary')
    const baselineTile = summary
      .find('.app-unit-type-summary__tile')
      .filter(
        (_, tile) => $(tile).find('h3').first().text() === 'On-site baseline'
      )

    expect($('.app-unit-type-summary')).toHaveLength(1)
    expect($('#area-habitats-heading')).toHaveLength(0)
    expect(summary.find('.app-unit-type-summary__tile')).toHaveLength(5)
    expect(baselineTile).toHaveLength(1)
    expect(baselineTile.find('p')).toHaveLength(1)
    expect(baselineTile.text()).not.toContain('View on-site')
  })

  test('orders habitat and tree rows by ref and links refs with featureId', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/area-baseline`,
      auth
    })

    const $ = load(result)
    const refs = $('tbody .govuk-table__row')
      .map((_, row) => $(row).find('a').first().text())
      .get()

    expect(refs).toEqual(['P-1', 'P-2', 'T-1'])
    expect($('tbody a').eq(0).attr('href')).toBe(
      `/baseline-habitat-details?featureId=${habitatP1.featureId}&projectId=${PROJECT_ID}&returnUrl=${AREA_BASELINE_RETURN}`
    )
    expect($('tbody a').eq(1).attr('href')).toBe(
      `/baseline-habitat-details?featureId=${habitatP2.featureId}&projectId=${PROJECT_ID}&returnUrl=${AREA_BASELINE_RETURN}`
    )
    expect($('tbody a').eq(2).attr('href')).toBe(
      `/baseline-habitat-details?featureId=${treeT1.featureId}&projectId=${PROJECT_ID}&returnUrl=${AREA_BASELINE_RETURN}`
    )
  })

  // MoJ's SortableTable compares a non-numeric data-sort-value with a plain
  // localeCompare, so the padded sort keys must survive that comparison in the
  // same order the server rendered them.
  test('keeps double-figure refs in server order when sorted as plain strings', async () => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: {
        project: {
          name: 'Many parcels',
          baseline: {
            units: { habitatsTotal: 4 },
            habitats: [
              { ...habitatP1, ref: 'P-10' },
              { ...habitatP1, ref: 'P-2' },
              { ...habitatP1, ref: 'P-11' },
              { ...habitatP1, ref: 'P-1' }
            ],
            trees: []
          }
        }
      }
    })

    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/area-baseline`,
      auth
    })

    const $ = load(result)
    const rendered = $('tbody .govuk-table__row')
      .map((_, row) => {
        const cell = $(row).find('td').first()
        return { ref: cell.text(), sortValue: cell.attr('data-sort-value') }
      })
      .get()

    expect(rendered.map(({ ref }) => ref)).toEqual([
      'P-1',
      'P-2',
      'P-10',
      'P-11'
    ])

    const clientSorted = [...rendered].sort((left, right) =>
      left.sortValue.localeCompare(right.sortValue)
    )

    expect(clientSorted.map(({ ref }) => ref)).toEqual(
      rendered.map(({ ref }) => ref)
    )
  })

  test('renders formatted columns for units, size, distinctiveness and condition', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/area-baseline`,
      auth
    })

    const $ = load(result)
    const firstRow = $('tbody .govuk-table__row').eq(0).text()
    const secondRow = $('tbody .govuk-table__row').eq(1).text()

    expect(firstRow).toContain('24.00')
    expect(firstRow).toContain('1ha')
    expect(firstRow).toContain('Grassland')
    expect(firstRow).toContain('Lowland meadows')
    expect(firstRow).toContain('V.High (8)')
    expect(firstRow).toContain('Good (3)')
    expect(secondRow).toContain('Low (2)')
    expect($('tfoot').text()).toContain('Total')
    expect($('tfoot').text()).toContain('25.20')
    expect($('tfoot').text()).toContain('3.0163ha')
  })

  test('lists vertical area habitats with the area habitats, sized in hectares and square metres, and counts them in the total area', async () => {
    const wall = {
      featureId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      ref: 'V-1',
      type: 'Facade-bound green wall',
      broadType: 'Urban',
      condition: 'Poor',
      conditionScore: 1,
      distinctiveness: 'Low',
      distinctivenessScore: 2,
      units: 0.08,
      sizeSquareMetres: 400
    }
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: {
        project: {
          ...projectWithHabitats.project,
          baseline: {
            ...projectWithHabitats.project.baseline,
            verticalHabitats: [wall]
          }
        }
      }
    })

    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/area-baseline`,
      auth
    })

    const $ = load(result)
    const rows = $('tbody .govuk-table__row')
    const wallRow = rows.filter(
      (_, row) => $(row).find('a').first().text() === 'V-1'
    )
    expect(rows).toHaveLength(4)
    expect(wallRow.find('a').attr('href')).toBe(
      `/baseline-habitat-details?featureId=${wall.featureId}&projectId=${PROJECT_ID}&returnUrl=${AREA_BASELINE_RETURN}`
    )
    expect(wallRow.text()).toContain('0.04ha')
    expect(wallRow.text()).not.toContain('m²')
    expect(wallRow.text()).toContain('Urban')
    expect(wallRow.text()).toContain('Facade-bound green wall')
    // 2 ha + 1 ha + 163 m² + 400 m², in hectares.
    expect($('tfoot').text()).toContain('3.0563ha')
  })

  // Strategic significance is fixed at Low (1) for MVS, so an uploaded category
  // such as habitatP1's 'High' is deliberately not surfaced here.
  test('renders the fixed Low (1) strategic significance for every row', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/area-baseline`,
      auth
    })

    const $ = load(result)
    const significanceColumn = $('thead th')
      .map((_, th) => $(th).text())
      .get()
      .indexOf('Strategic significance')
    const significanceCells = $('tbody .govuk-table__row')
      .map((_, row) => $(row).find('td').eq(significanceColumn).text())
      .get()

    expect(significanceCells).toEqual(['Low (1)', 'Low (1)', 'Low (1)'])
  })

  test("shows each row's status as a tag after Ref (BMD-1101)", async () => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: {
        project: {
          ...projectWithHabitats.project,
          baseline: {
            ...projectWithHabitats.project.baseline,
            habitats: [
              { ...habitatP1, status: 'Complete' },
              { ...habitatP2, status: 'Incomplete' }
            ],
            trees: []
          }
        }
      }
    })

    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/area-baseline`,
      auth
    })

    const $ = load(result)
    const [p1Status, p2Status] = $('tbody .govuk-table__row')
      .map((_, row) => $(row).find('td').eq(1))
      .get()

    expect($('thead th').eq(1).text()).toBe('Status')
    expect($('thead th').eq(1).attr('data-sort-ties-by-ref')).toBe('true')
    expect($(p1Status).find('strong.govuk-tag--grey').text()).toBe('Complete')
    expect($(p1Status).attr('data-sort-value')).toBe('Complete')
    expect($(p2Status).find('strong.govuk-tag--blue').text()).toBe('Incomplete')
    expect($('tfoot td').eq(1).text()).toBe('')
  })

  // BMD-1206 AC1: what the post-intervention habitats retain, enhance and
  // lose of each baseline habitat, as the backend saved it on import.
  test('shows Retained, Enhanced and Lost to the right of the grid, each as units and hectares, with no totals (BMD-1206)', async () => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: {
        project: {
          ...projectWithHabitats.project,
          postIntervention: {
            units: {},
            habitats: [],
            baselineOutcomes: [
              {
                layer: 'habitats',
                featureId: habitatP1.featureId,
                retained: { sizeSquareMetres: 5000, units: 12 },
                enhanced: { sizeSquareMetres: 2500, units: 6 },
                lost: { sizeSquareMetres: 2500, units: 6 }
              },
              {
                layer: 'trees',
                featureId: treeT1.featureId,
                retained: { sizeSquareMetres: 0, units: 0 },
                enhanced: { sizeSquareMetres: 0, units: 0 },
                lost: { sizeSquareMetres: 163, units: 0.2 }
              }
            ]
          }
        }
      }
    })

    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/area-baseline`,
      auth
    })

    const $ = load(result)
    const outcomesOf = (cells) => cells.slice(-3).map((cell) => $(cell).text())
    const rows = $('tbody .govuk-table__row')
      .map((_, row) => [outcomesOf($(row).find('td').get())])
      .get()

    expect(
      $('thead th')
        .map((_, th) => $(th).text())
        .get()
        .slice(-4)
    ).toEqual(['Strategic significance', 'Retained', 'Enhanced', 'Lost'])
    // Rows by ref: P-1, P-2, T-1. P-2 has no saved figures.
    expect(rows).toEqual([
      ['12.00 (0.5ha)', '6.00 (0.25ha)', '6.00 (0.25ha)'],
      ['No data', 'No data', 'No data'],
      ['0.00 (0.00ha)', '0.00 (0.00ha)', '0.20 (0.0163ha)']
    ])
    expect(outcomesOf($('tfoot td').get())).toEqual(['', '', ''])
  })

  test('shows No data in the Retained, Enhanced and Lost cells of a baseline-only project (BMD-1206 AC4)', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/area-baseline`,
      auth
    })

    const $ = load(result)
    const cells = $('tbody .govuk-table__row')
      .map((_, row) => $(row).find('td').get().slice(-3))
      .get()
      .map((cell) => $(cell).text())

    expect(cells).toEqual(Array.from({ length: 9 }, () => 'No data'))
  })

  test('keeps the header, habitat rows and totals row the same width', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/area-baseline`,
      auth
    })

    const $ = load(result)
    const headerCount = $('thead th').length
    const bodyRowWidths = $('tbody .govuk-table__row')
      .map((_, row) => $(row).find('td').length)
      .get()

    expect(headerCount).toBe(12)
    expect(bodyRowWidths).toEqual([headerCount, headerCount, headerCount])
    expect($('tfoot td')).toHaveLength(headerCount)
  })

  test('leaves a missing label blank, drops a missing score and excludes non-numeric units from the total', async () => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: {
        project: {
          name: 'Partial data',
          baseline: {
            units: { habitatsTotal: 24 },
            habitats: [
              {
                ...habitatP1,
                distinctiveness: null,
                distinctivenessScore: null,
                condition: 'Moderate',
                conditionScore: Number.NaN
              },
              { ...habitatP2, units: null, distinctiveness: '' }
            ],
            trees: []
          }
        }
      }
    })

    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/area-baseline`,
      auth
    })

    const $ = load(result)
    const firstRow = $('tbody .govuk-table__row').eq(0)
    const secondRow = $('tbody .govuk-table__row').eq(1)

    expect(firstRow.find('td').eq(6).text()).toBe('')
    expect(firstRow.find('td').eq(7).text()).toBe('Moderate')
    expect(secondRow.find('td').eq(6).text()).toBe('')
    // Only habitatP1's 24 units count; habitatP2's null is skipped, not NaN.
    expect($('tfoot td').eq(2).text()).toBe('24.00')
  })

  test('falls back to Project when the project has no name', async () => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: {
        project: {
          baseline: { units: { habitatsTotal: 0, treesTotal: 0 } }
        }
      }
    })

    const { result, statusCode } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/area-baseline`,
      auth
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain(
      `<span class="govuk-caption-l">${DEFAULT_PROJECT_NAME}</span>`
    )
  })

  test('shows a long ref cut short, but gives its link the whole ref for assistive technology (BMD-1058)', async () => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: {
        project: {
          name: 'Long refs',
          baseline: {
            units: { habitatsTotal: 24 },
            habitats: [
              { ...habitatP1, ref: 'H-01234567-north' },
              { ...habitatP1, featureId: 'other-id', ref: 'H-01234567-south' }
            ],
            trees: []
          }
        }
      }
    })

    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/area-baseline`,
      auth
    })

    const $ = load(result)
    const links = $('tbody .govuk-table__row td:first-child a')
      .map((_, link) => ({
        // What a screen reader names the link: everything but aria-hidden.
        name: $(link)
          .clone()
          .find('[aria-hidden="true"]')
          .remove()
          .end()
          .text(),
        visible: $(link)
          .clone()
          .find('.govuk-visually-hidden')
          .remove()
          .end()
          .text()
      }))
      .get()

    expect(links).toEqual([
      { name: 'H-01234567-north', visible: 'H-01234567…' },
      { name: 'H-01234567-south', visible: 'H-01234567…' }
    ])
  })

  test('falls back to the feature id for a blank ref and drops the link when there is no feature id', async () => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: {
        project: {
          name: 'Sparse refs',
          baseline: {
            units: { habitatsTotal: 24 },
            habitats: [
              { ...habitatP1, ref: null },
              { ref: '   ', units: 1, sizeSquareMetres: 100 }
            ],
            trees: []
          }
        }
      }
    })

    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/area-baseline`,
      auth
    })

    const $ = load(result)
    const refCells = $('tbody .govuk-table__row')
      .map((_, row) => {
        const cell = $(row).find('td').eq(0)
        return { text: cell.text(), linked: cell.find('a').length === 1 }
      })
      .get()

    expect(refCells).toContainEqual({ text: habitatP1.featureId, linked: true })
    expect(refCells).toContainEqual({ text: '', linked: false })
  })

  test('shows post-intervention figures in the tiles when the project has them', async () => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: {
        project: {
          name: 'With post intervention',
          baseline: {
            units: { habitatsTotal: 10, treesTotal: 0 },
            habitats: [habitatP1],
            trees: []
          },
          postIntervention: {
            ...tradingSummaryFigures('areaHabitats'),
            units: {
              habitatsTotal: 12,
              treesTotal: 0,
              habitatsNetUnitChange: 2,
              habitatsNetUnitChangePercentage: 20
            }
          }
        }
      }
    })

    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/area-baseline`,
      auth
    })

    const $ = load(result)
    const summary = $('.app-unit-type-summary')

    expect(summary.text()).toContain('20.00%')
    expect(summary.text()).toContain('10.00 units')
    expect(summary.text()).toContain('12.00 units')
    expect(summary.text()).toContain('2.00 units')
    expect($('.govuk-tag--green').text()).toBe('Met')
    expect(
      summary
        .find('a')
        .filter(
          (_, link) =>
            $(link).text().trim() === 'View on-site area post intervention'
        )
        .attr('href')
    ).toBe(`/projects/${PROJECT_ID}/area-post-intervention`)
    expect(
      $('nav[aria-label="Project summary"] a')
        .filter((_, link) => $(link).text() === 'Trading rules')
        .attr('href')
    ).toBe(`/projects/${PROJECT_ID}/area-trading-summary`)
    expect(
      summary
        .find('a')
        .filter((_, link) => $(link).text() === 'View area trading rules')
        .attr('href')
    ).toBe(`/projects/${PROJECT_ID}/area-trading-summary`)
  })

  test('loads every column as unsorted so the Ref heading is not highlighted', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/area-baseline`,
      auth
    })

    const $ = load(result)

    expect($('table').attr('data-module')).toBe('moj-sortable-table')
    expect($('table').hasClass('app-habitat-details-table')).toBe(true)
    expect($('th[aria-sort="none"]')).toHaveLength(12)
    expect($('th[aria-sort="ascending"]')).toHaveLength(0)
    expect($('.moj-scrollable-pane').attr('aria-label')).toBe(
      'Area habitat details'
    )
  })

  test('marks Baseline as the current nav item and keeps Area habitats as a link', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/area-baseline`,
      auth
    })

    const $ = load(result)
    const navigation = $('nav[aria-label="Project summary"]')

    expect(navigation.find('[aria-current="page"]').text()).toBe('Baseline')
    expect(
      navigation
        .find('a')
        .filter((_, link) => $(link).text() === 'Area habitats')
        .attr('href')
    ).toBe(`/projects/${PROJECT_ID}/area-summary`)
    expect(navigation.text()).toContain('Hedgerows')
    expect(navigation.text()).not.toContain('Watercourses')
    expect(
      navigation.find('a').filter((_, link) => $(link).text() === 'Baseline')
    ).toHaveLength(0)
    expect(navigation.find('.app-project-navigation__child')).toHaveLength(1)
    expect(navigation.text()).not.toContain('Trading rules')
    expect(navigation.text()).not.toContain('Post intervention')
    expect(
      $('.app-unit-type-summary a').filter(
        (_, link) => $(link).text() === 'View area trading rules'
      )
    ).toHaveLength(0)
  })

  test('redirects a project without baseline data to project summary', async () => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload: { project: { name: 'No baseline' } }
    })

    const { statusCode, headers } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/area-baseline`,
      auth
    })

    expect(statusCode).toBe(statusCodes.redirect)
    expect(headers.location).toBe(`/projects/${PROJECT_ID}/project-summary`)
  })

  test('rejects an invalid project id', async () => {
    const { statusCode } = await server.inject({
      method: 'GET',
      url: '/projects/not-a-uuid/area-baseline',
      auth
    })

    expect(statusCode).toBe(statusCodes.badRequest)
    expect(wreck.get).not.toHaveBeenCalled()
  })
})

describe('area baseline trading rules status', () => {
  let server

  // The backend derives these per request and returns them on the envelope,
  // beside `project` rather than inside it. `medium` and `low` deliberately
  // disagree with `overall` here: the page must read the site-wide verdict, and
  // a Low band can pass while the site fails.
  const projectWithStatus = (overall) => ({
    ...projectWithHabitats,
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
      url: `/projects/${PROJECT_ID}/area-baseline`,
      auth
    })
    return load(result)
  }

  // Selected on the heading rather than the tile's whole text, because the
  // net-percentage tile carries a tag of its own — matching loosely would let
  // this assert the wrong one.
  const tileByHeading = ($, heading) =>
    $('.app-unit-type-summary__tile').filter(
      (_, tile) => $(tile).find('h3').first().text() === heading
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

  test('shows Met in the trading rules tile', async () => {
    const $ = await renderWith(projectWithStatus('Met'))
    const tag = tileByHeading($, 'Trading Rules').find('.govuk-tag')

    expect(tag.text()).toBe('Met')
    expect(tag.hasClass('govuk-tag--green')).toBe(true)
  })

  test('shows Not met in the trading rules tile', async () => {
    const $ = await renderWith(projectWithStatus('Not met'))
    const tag = tileByHeading($, 'Trading Rules').find('.govuk-tag')

    expect(tag.text()).toBe('Not met')
    expect(tag.hasClass('govuk-tag--red')).toBe(true)
  })

  test('reads the trading-rules verdict, not the net-gain one beside it', async () => {
    // The net percentage tile carries its own Met / Not met tag for the 10%
    // net-gain target — same words, same colours, different rule. With the two
    // verdicts deliberately opposed, crossed wiring cannot pass this.
    const $ = await renderWith(projectWithStatus('Met'))
    const tradingTag = tileByHeading($, 'Trading Rules').find('.govuk-tag')
    const netGainTag = tileByHeading(
      $,
      'Total on-site net percentage change'
    ).find('.govuk-tag')

    expect(tradingTag.text()).toBe('Met')
    expect(tradingTag.hasClass('govuk-tag--green')).toBe(true)
    expect(netGainTag.text()).toBe('Not met')
    expect(netGainTag.hasClass('govuk-tag--red')).toBe(true)
  })

  test('shows no status when the backend returns no verdict', async () => {
    // Unknown is not failed — a red "Not met" would claim the site was assessed.
    const $ = await renderWith({
      ...projectWithHabitats,
      tradingRuleStatuses: { areaHabitats: { overall: null } }
    })

    expect(tileByHeading($, 'Trading Rules').find('.govuk-tag')).toHaveLength(0)
  })

  test('shows no status when the envelope carries no statuses at all', async () => {
    const $ = await renderWith(projectWithHabitats)

    expect(tileByHeading($, 'Trading Rules').find('.govuk-tag')).toHaveLength(0)
  })

  test('shows no status for a verdict it does not recognise', async () => {
    const $ = await renderWith(projectWithStatus('Partially met'))

    expect(tileByHeading($, 'Trading Rules').find('.govuk-tag')).toHaveLength(0)
  })
})
