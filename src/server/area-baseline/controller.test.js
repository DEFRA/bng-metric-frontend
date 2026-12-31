import { createServer } from '../server.js'
import { DEFAULT_PROJECT_NAME, statusCodes } from '../common/constants.js'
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

    const document = parseHtml(result)
    const tiles = all(
      document,
      '.app-unit-type-summary .app-unit-type-summary__tile'
    )
    const baselineTile = tiles.filter(
      (tile) => tile.querySelector('h3')?.textContent === 'On-site baseline'
    )

    expect(all(document, '.app-unit-type-summary')).toHaveLength(1)
    expect(all(document, '#area-habitats-heading')).toHaveLength(0)
    expect(tiles).toHaveLength(5)
    expect(baselineTile).toHaveLength(1)
    expect(baselineTile.flatMap((tile) => all(tile, 'p'))).toHaveLength(1)
    expect(baselineTile.map((tile) => tile.textContent).join('')).not.toContain(
      'View on-site'
    )
  })

  test('orders habitat and tree rows by ref and links refs with featureId', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/area-baseline`,
      auth
    })

    const document = parseHtml(result)
    const refs = all(document, 'tbody .govuk-table__row').map(
      (row) => row.querySelector('a').textContent
    )
    const links = all(document, 'tbody a')

    expect(refs).toEqual(['P-1', 'P-2', 'T-1'])
    expect(links[0].getAttribute('href')).toBe(
      `/baseline-habitat-details?featureId=${habitatP1.featureId}&projectId=${PROJECT_ID}&returnUrl=${AREA_BASELINE_RETURN}`
    )
    expect(links[1].getAttribute('href')).toBe(
      `/baseline-habitat-details?featureId=${habitatP2.featureId}&projectId=${PROJECT_ID}&returnUrl=${AREA_BASELINE_RETURN}`
    )
    expect(links[2].getAttribute('href')).toBe(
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

    const document = parseHtml(result)
    const rendered = all(document, 'tbody .govuk-table__row').map((row) => {
      const cell = row.querySelector('td')
      return {
        ref: cell.textContent,
        sortValue: cell.getAttribute('data-sort-value')
      }
    })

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

    const document = parseHtml(result)
    const [firstRow, secondRow] = all(document, 'tbody .govuk-table__row').map(
      (row) => row.textContent
    )

    expect(firstRow).toContain('24.00')
    expect(firstRow).toContain('1ha')
    expect(firstRow).toContain('Grassland')
    expect(firstRow).toContain('Lowland meadows')
    expect(firstRow).toContain('V.High (8)')
    expect(firstRow).toContain('Good (3)')
    expect(secondRow).toContain('Low (2)')
    expect(text(document, 'tfoot')).toContain('Total')
    expect(text(document, 'tfoot')).toContain('25.20')
    expect(text(document, 'tfoot')).toContain('3.0163ha')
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

    const document = parseHtml(result)
    const rows = all(document, 'tbody .govuk-table__row')
    const wallRows = rows.filter(
      (row) => row.querySelector('a')?.textContent === 'V-1'
    )
    const wallRow = wallRows.map((row) => row.textContent).join('')
    expect(rows).toHaveLength(4)
    expect(
      wallRows.flatMap((row) => all(row, 'a'))[0].getAttribute('href')
    ).toBe(
      `/baseline-habitat-details?featureId=${wall.featureId}&projectId=${PROJECT_ID}&returnUrl=${AREA_BASELINE_RETURN}`
    )
    expect(wallRow).toContain('0.04ha')
    expect(wallRow).not.toContain('m²')
    expect(wallRow).toContain('Urban')
    expect(wallRow).toContain('Facade-bound green wall')
    // 2 ha + 1 ha + 163 m² + 400 m², in hectares.
    expect(text(document, 'tfoot')).toContain('3.0563ha')
  })

  // Strategic significance is fixed at Low (1) for MVS, so an uploaded category
  // such as habitatP1's 'High' is deliberately not surfaced here.
  test('renders the fixed Low (1) strategic significance for every row', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/area-baseline`,
      auth
    })

    const document = parseHtml(result)
    const significanceColumn = all(document, 'thead th')
      .map((th) => th.textContent)
      .indexOf('Strategic significance')
    const significanceCells = all(document, 'tbody .govuk-table__row').map(
      (row) => all(row, 'td')[significanceColumn].textContent
    )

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

    const document = parseHtml(result)
    const [p1Status, p2Status] = all(document, 'tbody .govuk-table__row').map(
      (row) => all(row, 'td')[1]
    )
    const statusHeading = all(document, 'thead th')[1]

    expect(statusHeading.textContent).toBe('Status')
    expect(statusHeading.getAttribute('data-sort-ties-by-ref')).toBe('true')
    expect(text(p1Status, 'strong.govuk-tag--grey')).toBe('Complete')
    expect(p1Status.getAttribute('data-sort-value')).toBe('Complete')
    expect(text(p2Status, 'strong.govuk-tag--blue')).toBe('Incomplete')
    expect(all(document, 'tfoot td')[1].textContent).toBe('')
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

    const document = parseHtml(result)
    const outcomesOf = (cells) =>
      cells.slice(-3).map((cell) => cell.textContent)
    const rows = all(document, 'tbody .govuk-table__row').map((row) =>
      outcomesOf(all(row, 'td'))
    )

    expect(
      all(document, 'thead th')
        .map((th) => th.textContent)
        .slice(-4)
    ).toEqual(['Strategic significance', 'Retained', 'Enhanced', 'Lost'])
    // Rows by ref: P-1, P-2, T-1. P-2 has no saved figures.
    expect(rows).toEqual([
      ['12.00 (0.5ha)', '6.00 (0.25ha)', '6.00 (0.25ha)'],
      ['No data', 'No data', 'No data'],
      ['0.00 (0.00ha)', '0.00 (0.00ha)', '0.20 (0.0163ha)']
    ])
    expect(outcomesOf(all(document, 'tfoot td'))).toEqual(['', '', ''])
  })

  test('shows No data in the Retained, Enhanced and Lost cells of a baseline-only project (BMD-1206 AC4)', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/area-baseline`,
      auth
    })

    const document = parseHtml(result)
    const cells = all(document, 'tbody .govuk-table__row')
      .flatMap((row) => all(row, 'td').slice(-3))
      .map((cell) => cell.textContent)

    expect(cells).toEqual(Array.from({ length: 9 }, () => 'No data'))
  })

  test('keeps the header, habitat rows and totals row the same width', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/area-baseline`,
      auth
    })

    const document = parseHtml(result)
    const headerCount = all(document, 'thead th').length
    const bodyRowWidths = all(document, 'tbody .govuk-table__row').map(
      (row) => all(row, 'td').length
    )

    expect(headerCount).toBe(12)
    expect(bodyRowWidths).toEqual([headerCount, headerCount, headerCount])
    expect(all(document, 'tfoot td')).toHaveLength(headerCount)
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

    const document = parseHtml(result)
    const [firstRow, secondRow] = all(document, 'tbody .govuk-table__row')

    expect(all(firstRow, 'td')[6].textContent).toBe('')
    expect(all(firstRow, 'td')[7].textContent).toBe('Moderate')
    expect(all(secondRow, 'td')[6].textContent).toBe('')
    // Only habitatP1's 24 units count; habitatP2's null is skipped, not NaN.
    expect(all(document, 'tfoot td')[2].textContent).toBe('24.00')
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

    const document = parseHtml(result)
    const textWithout = (element, selector) => {
      const copy = element.cloneNode(true)
      all(copy, selector).forEach((hidden) => hidden.remove())
      return copy.textContent
    }
    const links = all(document, 'tbody .govuk-table__row td:first-child a').map(
      (link) => ({
        // What a screen reader names the link: everything but aria-hidden.
        name: textWithout(link, '[aria-hidden="true"]'),
        visible: textWithout(link, '.govuk-visually-hidden')
      })
    )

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

    const document = parseHtml(result)
    const refCells = all(document, 'tbody .govuk-table__row').map((row) => {
      const cell = all(row, 'td')[0]
      return { text: cell.textContent, linked: all(cell, 'a').length === 1 }
    })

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

    const document = parseHtml(result)
    const summary = text(document, '.app-unit-type-summary')
    const summaryLinks = all(document, '.app-unit-type-summary a')

    expect(summary).toContain('20.00%')
    expect(summary).toContain('10.00 units')
    expect(summary).toContain('12.00 units')
    expect(summary).toContain('2.00 units')
    expect(text(document, '.govuk-tag--green')).toBe('Met')
    expect(
      summaryLinks
        .find(
          (link) =>
            link.textContent.trim() === 'View on-site area post intervention'
        )
        .getAttribute('href')
    ).toBe(`/projects/${PROJECT_ID}/area-post-intervention`)
    expect(
      all(document, 'nav[aria-label="Project summary"] a')
        .find((link) => link.textContent === 'Trading rules')
        .getAttribute('href')
    ).toBe(`/projects/${PROJECT_ID}/area-trading-summary`)
    expect(
      summaryLinks
        .find((link) => link.textContent === 'View area trading rules')
        .getAttribute('href')
    ).toBe(`/projects/${PROJECT_ID}/area-trading-summary`)
  })

  test('loads every column as unsorted so the Ref heading is not highlighted', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/area-baseline`,
      auth
    })

    const document = parseHtml(result)

    expect(document.querySelector('table').getAttribute('data-module')).toBe(
      'moj-sortable-table'
    )
    expect(
      all(document, 'table').some((table) =>
        table.classList.contains('app-habitat-details-table')
      )
    ).toBe(true)
    expect(all(document, 'th[aria-sort="none"]')).toHaveLength(12)
    expect(all(document, 'th[aria-sort="ascending"]')).toHaveLength(0)
    expect(
      document.querySelector('.moj-scrollable-pane').getAttribute('aria-label')
    ).toBe('Area habitat details')
  })

  test('marks Baseline as the current nav item and keeps Area habitats as a link', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: `/projects/${PROJECT_ID}/area-baseline`,
      auth
    })

    const document = parseHtml(result)
    const navigation = 'nav[aria-label="Project summary"]'
    const navigationLinks = all(document, `${navigation} a`)

    expect(text(document, `${navigation} [aria-current="page"]`)).toBe(
      'Baseline'
    )
    expect(
      navigationLinks
        .find((link) => link.textContent === 'Area habitats')
        .getAttribute('href')
    ).toBe(`/projects/${PROJECT_ID}/area-summary`)
    expect(text(document, navigation)).toContain('Hedgerows')
    expect(text(document, navigation)).not.toContain('Watercourses')
    expect(
      navigationLinks.filter((link) => link.textContent === 'Baseline')
    ).toHaveLength(0)
    expect(
      all(document, `${navigation} .app-project-navigation__child`)
    ).toHaveLength(1)
    expect(text(document, navigation)).not.toContain('Trading rules')
    expect(text(document, navigation)).not.toContain('Post intervention')
    expect(
      all(document, '.app-unit-type-summary a').filter(
        (link) => link.textContent === 'View area trading rules'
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
    return parseHtml(result)
  }

  // Selected on the heading rather than the tile's whole text, because the
  // net-percentage tile carries a tag of its own — matching loosely would let
  // this assert the wrong one.
  const tagsInTileByHeading = (document, heading) =>
    all(document, '.app-unit-type-summary__tile')
      .filter((tile) => tile.querySelector('h3')?.textContent === heading)
      .flatMap((tile) => all(tile, '.govuk-tag'))
  const tagText = (tags) => tags.map((tag) => tag.textContent).join('')
  const someHasClass = (tags, className) =>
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

  test('shows Met in the trading rules tile', async () => {
    const document = await renderWith(projectWithStatus('Met'))
    const tags = tagsInTileByHeading(document, 'Trading Rules')

    expect(tagText(tags)).toBe('Met')
    expect(someHasClass(tags, 'govuk-tag--green')).toBe(true)
  })

  test('shows Not met in the trading rules tile', async () => {
    const document = await renderWith(projectWithStatus('Not met'))
    const tags = tagsInTileByHeading(document, 'Trading Rules')

    expect(tagText(tags)).toBe('Not met')
    expect(someHasClass(tags, 'govuk-tag--red')).toBe(true)
  })

  test('reads the trading-rules verdict, not the net-gain one beside it', async () => {
    // The net percentage tile carries its own Met / Not met tag for the 10%
    // net-gain target — same words, same colours, different rule. With the two
    // verdicts deliberately opposed, crossed wiring cannot pass this.
    const document = await renderWith(projectWithStatus('Met'))
    const tradingTags = tagsInTileByHeading(document, 'Trading Rules')
    const netGainTags = tagsInTileByHeading(
      document,
      'Total on-site net percentage change'
    )

    expect(tagText(tradingTags)).toBe('Met')
    expect(someHasClass(tradingTags, 'govuk-tag--green')).toBe(true)
    expect(tagText(netGainTags)).toBe('Not met')
    expect(someHasClass(netGainTags, 'govuk-tag--red')).toBe(true)
  })

  test('shows no status when the backend returns no verdict', async () => {
    // Unknown is not failed — a red "Not met" would claim the site was assessed.
    const document = await renderWith({
      ...projectWithHabitats,
      tradingRuleStatuses: { areaHabitats: { overall: null } }
    })

    expect(tagsInTileByHeading(document, 'Trading Rules')).toHaveLength(0)
  })

  test('shows no status when the envelope carries no statuses at all', async () => {
    const document = await renderWith(projectWithHabitats)

    expect(tagsInTileByHeading(document, 'Trading Rules')).toHaveLength(0)
  })

  test('shows no status for a verdict it does not recognise', async () => {
    const document = await renderWith(projectWithStatus('Partially met'))

    expect(tagsInTileByHeading(document, 'Trading Rules')).toHaveLength(0)
  })
})
