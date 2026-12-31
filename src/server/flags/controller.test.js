import { createServer } from '../server.js'
import { statusCodes } from '../common/constants.js'
import { wreck } from '../common/helpers/wreck-client.js'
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
const BASELINE_ID = '22222222-2222-4222-8222-222222222222'
const CREATED_ID = '33333333-3333-4333-8333-333333333333'
const ENHANCED_ID = '44444444-4444-4444-8444-444444444444'
const FLAGS_URL = `/projects/${PROJECT_ID}/flags`
const auth = {
  strategy: 'session',
  credentials: {
    sub: 'test-user',
    email: 'test@example.com',
    roles: ['aaa-bbb:bng completer:3']
  }
}

const FLAG1_TEXT =
  'Provide evidence that the habitat has reached target condition.'
const FLAG7_TEXT =
  "Provide evidence to show that the 'fairly' category has been used correctly."
const FLAG8_TEXT = 'Ensure that the change in habitat type is BNG compliant.'
const FLAG10_TEXT = 'Ensure watercourse details are provided.'
const FLAG11_TEXT =
  'The enhanced length of this watercourse is longer than its baseline length. Check that the lengths are correct.'
const NOT_WORKED_OUT_TEST_ID = 'flags-not-worked-out-message'
const NOT_WORKED_OUT_TEXT =
  'Flags have not been checked for every habitat in this project. Upload the file again to check them.'

function flaggedProject() {
  return {
    project: {
      name: 'Riverbank restoration',
      baseline: {
        habitats: [
          {
            featureId: BASELINE_ID,
            ref: 'B-A10',
            type: 'Modified grassland',
            comment: 'Surveyed in May.\nRe-checked in June.',
            orangeFlags: ['FLAG7']
          },
          { ref: 'B-A3', type: 'Bramble scrub', orangeFlags: [] }
        ],
        watercourses: [
          {
            ref: 'B-W1',
            type: 'Ditches',
            orangeFlags: ['FLAG10', 'FLAG7']
          }
        ]
      },
      postIntervention: {
        habitats: [
          {
            featureId: CREATED_ID,
            ref: 'B-A2',
            retentionCategory: 'Created',
            // The type is read from `proposed`, not a conflicting root value.
            type: 'Bramble scrub',
            proposed: { type: 'Mixed scrub' },
            comment: '   ',
            orangeFlags: ['FLAG8', 'FLAG1']
          },
          {
            featureId: ENHANCED_ID,
            ref: 'P-H1',
            retentionCategory: 'Retained',
            type: 'Native hedgerow',
            orangeFlags: ['FLAG7']
          }
        ],
        hedgerows: [
          {
            featureId: ENHANCED_ID,
            ref: 'P-H2',
            retentionCategory: 'Enhanced',
            // An older document: no `proposed`, so the root type is shown.
            type: 'Native hedgerow',
            orangeFlags: ['FLAG1']
          }
        ]
      }
    }
  }
}

function tableRows(document) {
  return all(document, '[data-testid="flags-table"] tbody tr').map((row) =>
    all(row, 'td').map((cell) => cell.textContent.trim())
  )
}

describe('Flags page', () => {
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

  async function loadFlagsPage(payload = flaggedProject()) {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: statusCodes.ok },
      payload
    })
    const response = await server.inject({
      method: 'GET',
      url: FLAGS_URL,
      auth
    })
    return { ...response, document: parseHtml(response.result) }
  }

  test('shows the project name, heading and Upload file button (AC1)', async () => {
    const { statusCode, document } = await loadFlagsPage()

    expect(statusCode).toBe(statusCodes.ok)
    expect(text(document, 'h1').trim()).toBe('Flags')
    expect(text(document, '.govuk-caption-l').trim()).toBe(
      'Riverbank restoration'
    )
    expect(all(document, 'nav[aria-label="Flags"]')).toHaveLength(1)

    expect(text(document, '[data-testid="upload-file-button"]').trim()).toBe(
      'Upload file'
    )
    expect(
      document
        .querySelector('[data-testid="upload-file-button"]')
        .getAttribute('href')
    ).toBe(
      `/projects/${PROJECT_ID}/upload-file?returnUrl=${encodeURIComponent(FLAGS_URL)}`
    )
  })

  test('lists one row per flagged habitat, sorted by Ref (AC2, AC3, AC5)', async () => {
    const { document } = await loadFlagsPage()

    expect(
      all(document, '[data-testid="flags-table"] thead th').map((th) =>
        th.textContent.trim()
      )
    ).toEqual([
      'Stage',
      'Ref',
      'Unit type',
      'Habitat type',
      'Flag',
      'Supporting information'
    ])
    // B-A3 has no flags and P-H1 is Retained, so neither is listed. B-A2
    // precedes B-A10: Refs compare their numbers as numbers.
    expect(tableRows(document)).toEqual([
      [
        'Created',
        'B-A2',
        'Area',
        'Mixed scrub',
        `${FLAG1_TEXT}${FLAG8_TEXT}`,
        'No data'
      ],
      [
        'Baseline',
        'B-A10',
        'Area',
        'Modified grassland',
        FLAG7_TEXT,
        'Surveyed in May.\nRe-checked in June.'
      ],
      [
        'Baseline',
        'B-W1',
        'Watercourse',
        'Ditches',
        `${FLAG7_TEXT}${FLAG10_TEXT}`,
        'No data'
      ],
      ['Enhanced', 'P-H2', 'Hedgerow', 'Native hedgerow', FLAG1_TEXT, 'No data']
    ])
  })

  test('lists a baseline watercourse with the Check lengths flag, stacked with its other flags (BMD-1244 AC6)', async () => {
    const { document } = await loadFlagsPage({
      project: {
        name: 'Remeandered river',
        baseline: {
          habitats: [],
          watercourses: [
            {
              ref: 'B-W2',
              type: 'Ditches',
              orangeFlags: ['FLAG11', 'FLAG7']
            }
          ]
        },
        postIntervention: {
          watercourses: [
            {
              ref: 'P-W2',
              retentionCategory: 'Enhanced',
              type: 'Ditches',
              orangeFlags: []
            }
          ]
        }
      }
    })

    expect(tableRows(document)).toEqual([
      [
        'Baseline',
        'B-W2',
        'Watercourse',
        'Ditches',
        `${FLAG7_TEXT}${FLAG11_TEXT}`,
        'No data'
      ]
    ])
  })

  test('stacks each flag on its own line in Flag ref order (AC3)', async () => {
    const { document } = await loadFlagsPage()

    const cell = all(
      document.querySelector('[data-testid="flags-table"] tbody tr'),
      'td'
    )[4]
    const lines = all(cell, 'ul li').map((li) => li.textContent)
    expect(lines).toEqual([FLAG1_TEXT, FLAG8_TEXT])
    // Safari drops list semantics from an unstyled list without it.
    expect(cell.querySelector('ul').getAttribute('role')).toBe('list')
  })

  test('marks Ref as sorted ascending and Flag and Supporting information as not sortable (AC2, AC5)', async () => {
    const { document } = await loadFlagsPage()

    const ariaSort = all(document, '[data-testid="flags-table"] thead th').map(
      (th) => th.getAttribute('aria-sort') ?? 'unsortable'
    )
    expect(ariaSort).toEqual([
      'none',
      'ascending',
      'none',
      'none',
      'unsortable',
      'unsortable'
    ])
    expect(
      document
        .querySelector('[data-testid="flags-table"]')
        .getAttribute('data-ref-column')
    ).toBe('1')
    expect(all(document, '[data-testid="flags-table"] tfoot')).toHaveLength(0)
  })

  test('links each Ref to its stage’s habitat details page (AC9), a baseline habitat’s naming this page for Back and Cancel', async () => {
    const { document } = await loadFlagsPage()

    const hrefs = all(document, '[data-testid="flags-table"] tbody tr').map(
      (row) => all(row, 'td')[1].querySelector('a')?.getAttribute('href') ?? ''
    )
    expect(hrefs).toEqual([
      `/post-intervention-habitat-details?featureId=${CREATED_ID}&projectId=${PROJECT_ID}`,
      `/baseline-habitat-details?featureId=${BASELINE_ID}&projectId=${PROJECT_ID}&returnUrl=${encodeURIComponent(FLAGS_URL)}`,
      // No featureId, so nothing to link to.
      '',
      `/post-intervention-habitat-details?featureId=${ENHANCED_ID}&projectId=${PROJECT_ID}`
    ])
    expect(all(document, '[data-testid="flags-table"] a[target]')).toHaveLength(
      0
    )
    // Only the habitat lists give a Ref link a row id: this page may list a
    // habitat at both stages.
    expect(all(document, '[data-testid="flags-table"] a[id]')).toHaveLength(0)
  })

  test('shows a message in place of the table when nothing is flagged (AC6)', async () => {
    const { statusCode, document } = await loadFlagsPage({
      project: {
        name: 'Riverbank restoration',
        baseline: { habitats: [{ ref: 'B-A1', orangeFlags: [] }] }
      }
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(text(document, 'h1').trim()).toBe('Flags')
    expect(all(document, '[data-testid="upload-file-button"]')).toHaveLength(1)
    expect(all(document, '[data-testid="flags-table"]')).toHaveLength(0)
    expect(text(document, '[data-testid="no-flags-message"]').trim()).toBe(
      'No orange flags'
    )
    expect(
      all(document, `[data-testid="${NOT_WORKED_OUT_TEST_ID}"]`)
    ).toHaveLength(0)
  })

  test('asks for the file again, not "no flags", when flags were never worked out', async () => {
    // Saved before BMD-822: no habitat has an orangeFlags field.
    const { statusCode, document } = await loadFlagsPage({
      project: {
        name: 'Riverbank restoration',
        baseline: { habitats: [{ ref: 'B-A1', type: 'Modified grassland' }] }
      }
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(
      text(document, `[data-testid="${NOT_WORKED_OUT_TEST_ID}"]`).trim()
    ).toBe(NOT_WORKED_OUT_TEXT)
    expect(all(document, '[data-testid="no-flags-message"]')).toHaveLength(0)
    expect(all(document, '[data-testid="flags-table"]')).toHaveLength(0)
  })

  test('lists the flags it has, under the message, when only some were worked out', async () => {
    const project = flaggedProject()
    project.project.baseline.habitats.push({
      ref: 'B-A20',
      type: 'Bramble scrub'
    })

    const { document } = await loadFlagsPage(project)

    expect(
      text(document, `[data-testid="${NOT_WORKED_OUT_TEST_ID}"]`).trim()
    ).toBe(NOT_WORKED_OUT_TEXT)
    expect(tableRows(document)).toHaveLength(4)
    expect(all(document, '[data-testid="no-flags-message"]')).toHaveLength(0)
  })

  test('shows no upload-again message when every habitat has its flags', async () => {
    const { document } = await loadFlagsPage()

    expect(
      all(document, `[data-testid="${NOT_WORKED_OUT_TEST_ID}"]`)
    ).toHaveLength(0)
  })

  test('shows Flags, as the current item, between Summary and Area habitats', async () => {
    const { document } = await loadFlagsPage()
    const navigation = 'nav[aria-label="Flags"]'

    expect(
      all(document, `${navigation} li`)
        .map((el) => el.textContent.trim())
        .slice(0, 3)
    ).toEqual(['Summary', 'Flags', 'Area habitats'])
    expect(text(document, `${navigation} [aria-current="page"]`)).toBe('Flags')
    expect(all(document, `${navigation} [aria-current="page"]`)).toHaveLength(1)
  })

  test('redirects to the project summary when there is no baseline', async () => {
    const { statusCode, headers } = await loadFlagsPage({
      project: { name: 'Riverbank restoration' }
    })

    expect(statusCode).toBe(statusCodes.redirect)
    expect(headers.location).toBe(`/projects/${PROJECT_ID}/project-summary`)
  })
})
