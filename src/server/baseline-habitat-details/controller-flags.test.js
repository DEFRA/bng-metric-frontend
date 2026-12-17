import { load } from 'cheerio'

import { createServer } from '../server.js'
import { statusCodes } from '../common/constants.js'
import { MAX_COMMENT_LENGTH } from '../common/helpers/habitat-comment.js'
import { ORANGE_FLAG_TEXT } from '../common/helpers/orange-flags.js'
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

const authedAuth = {
  strategy: 'session',
  credentials: {
    sub: 'test-user',
    email: 'test@example.com',
    roles: ['aaa-bbb:bng completer:3']
  }
}

const projectId = 'aa0e8400-e29b-41d4-a716-446655440000'
const areaId = 'aa0e8400-e29b-41d4-a716-446655440001'
const treeId = 'aa0e8400-e29b-41d4-a716-446655440003'
const hedgerowId = 'bb0e8400-e29b-41d4-a716-446655440012'
const watercourseId = 'cc0e8400-e29b-41d4-a716-446655440013'

const PROJECT_NAME = 'Greenfield Meadow Restoration'
const FLAGS_PANEL = '[data-testid="habitat-flags"]'

const area = {
  featureId: areaId,
  ref: 'A1',
  type: 'Modified grassland',
  broadType: 'Grassland',
  distinctiveness: 'Low',
  distinctivenessScore: 2,
  condition: 'Fairly Good',
  sizeSquareMetres: 25000,
  units: 15,
  comment: null
}
const tree = {
  featureId: treeId,
  ref: 'T1',
  type: 'Urban tree',
  broadType: 'Individual trees',
  treeSize: 'Medium',
  count: 1,
  distinctiveness: 'Medium',
  distinctivenessScore: 4,
  condition: 'Fairly Poor',
  sizeSquareMetres: 163,
  units: 0.2,
  comment: null,
  orangeFlags: ['FLAG7']
}
const hedgerow = {
  featureId: hedgerowId,
  ref: 'H1',
  type: 'Native hedgerow',
  distinctiveness: 'Low',
  distinctivenessScore: 2,
  condition: 'Good',
  sizeMetres: 1000,
  units: 4,
  comment: null,
  orangeFlags: []
}
const watercourse = {
  featureId: watercourseId,
  ref: 'W1',
  type: 'Ditches',
  distinctiveness: 'Medium',
  distinctivenessScore: 4,
  condition: 'Fairly Good',
  watercourseEncroachment: 'Minor',
  riparianEncroachment: 'Major/Major',
  sizeMetres: 500,
  units: 2,
  comment: null,
  orangeFlags: ['FLAG7']
}

const projectWithPostIntervention = {
  project: {
    name: PROJECT_NAME,
    baseline: {},
    postIntervention: { units: {} }
  }
}
const projectWithoutPostIntervention = {
  project: { name: PROJECT_NAME, baseline: {} }
}

const referencePayloads = [
  [
    '/reference/habitat-types-by-broad',
    {
      Grassland: [
        {
          name: 'Modified grassland',
          distinctiveness: 'Low',
          distinctivenessScore: 2
        }
      ],
      'Individual trees': [
        {
          name: 'Urban tree',
          distinctiveness: 'Medium',
          distinctivenessScore: 4
        }
      ]
    }
  ],
  [
    '/reference/trading-rules',
    {
      Low: 'Same distinctiveness or better habitat required ≥',
      Medium:
        'Same broad habitat or a higher distinctiveness habitat required (≥)'
    }
  ],
  [
    '/reference/hedgerow-types',
    [
      {
        name: 'Native hedgerow',
        distinctiveness: 'Low',
        distinctivenessScore: 2
      }
    ]
  ],
  [
    '/reference/watercourse-types',
    [{ name: 'Ditches', distinctiveness: 'Medium', distinctivenessScore: 4 }]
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

/**
 * Serve the project and its features, with the area habitat's saved flags
 * set to `areaFlags` (left off altogether when undefined). The watercourse's
 * saved flags are set to `watercourseFlags`; when that is undefined the
 * fixture's own `['FLAG7']` stays, and `[]` clears it.
 */
function serve(project, areaFlags, watercourseFlags) {
  const areaFeature =
    areaFlags === undefined ? area : { ...area, orangeFlags: areaFlags }
  const payloads = [
    [
      `/projects/${projectId}/features/${areaId}`,
      { type: 'habitat', feature: areaFeature }
    ],
    [
      `/projects/${projectId}/features/${treeId}`,
      { type: 'tree', feature: tree }
    ],
    [
      `/projects/${projectId}/features/${hedgerowId}`,
      { type: 'hedgerow', feature: hedgerow }
    ],
    [
      `/projects/${projectId}/features/${watercourseId}`,
      {
        type: 'watercourse',
        feature:
          watercourseFlags === undefined
            ? watercourse
            : { ...watercourse, orangeFlags: watercourseFlags }
      }
    ],
    [`/projects/${projectId}`, project],
    ...referencePayloads
  ]
  vi.mocked(wreck.get).mockImplementation((u) => {
    if (u.includes('/reference/conditions')) {
      return Promise.resolve({
        res: { statusCode: statusCodes.ok },
        payload: [
          { condition: 'Good', score: 3 },
          { condition: 'Fairly Good', score: 2.5 },
          { condition: 'Fairly Poor', score: 1.5 },
          { condition: 'Poor', score: 1 }
        ]
      })
    }
    // The watercourse trading rules are asked for with a query string.
    const path = u.split('?')[0]
    const match = payloads.find(([suffix]) => path.endsWith(suffix))
    return Promise.resolve(
      match
        ? { res: { statusCode: statusCodes.ok }, payload: match[1] }
        : { res: { statusCode: statusCodes.notFound }, payload: null }
    )
  })
}

/** The text of each item in the flags panel, in page order. */
function flagItems($) {
  return $(`${FLAGS_PANEL} li`)
    .map((_i, el) => $(el).text().trim())
    .get()
}

describe('#baselineHabitatDetails - flags', () => {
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
  })

  afterEach(() => {
    vi.mocked(wreck.get).mockReset()
  })

  const get = async (featureId) => {
    const { statusCode, result } = await server.inject({
      method: 'GET',
      url: `/baseline-habitat-details?featureId=${featureId}&projectId=${projectId}`,
      auth: authedAuth
    })
    expect(statusCode).toBe(statusCodes.ok)
    return load(result)
  }

  describe('a habitat with one flag', () => {
    beforeEach(() => {
      serve(projectWithoutPostIntervention, ['FLAG7'])
    })

    it('shows a Flags panel listing the flag’s text', async () => {
      const $ = await get(areaId)
      const panel = $(FLAGS_PANEL)

      expect(panel).toHaveLength(1)
      expect(panel.find('h2').text().trim()).toBe('Flags')
      expect(panel.find('> ul.govuk-list--bullet')).toHaveLength(1)
      expect(flagItems($)).toEqual([ORANGE_FLAG_TEXT.FLAG7])
    })

    it('draws the panel as the flags panel, with a medium "Flags" heading', async () => {
      const $ = await get(areaId)
      const panel = $(FLAGS_PANEL)

      expect(panel.hasClass('app-flags-card')).toBe(true)
      expect(panel.hasClass('govuk-summary-card')).toBe(false)
      expect(panel.find('> h2.govuk-heading-m').text().trim()).toBe('Flags')
    })

    it('puts the panel below the page heading and above the Baseline details section', async () => {
      const $ = await get(areaId)
      const headings = $('h1, h2')
        .map((_i, el) => $(el).text().trim())
        .get()

      expect(headings.indexOf('Flags')).toBeGreaterThan(
        headings.findIndex((text) => text.includes('Habitat A1'))
      )
      expect(headings.indexOf('Flags')).toBeLessThan(
        headings.indexOf('Baseline details')
      )
    })

    it('shows the flag as plain text: no link, icon or control', async () => {
      const $ = await get(areaId)
      const panel = $(FLAGS_PANEL)

      expect(panel.find('a, button, input, svg, img')).toHaveLength(0)
    })

    it('leaves the rest of the page as it was', async () => {
      const $ = await get(areaId)

      expect($('form#habitat-details-form')).toHaveLength(1)
      expect($('select#condition')).toHaveLength(1)
    })
  })

  describe('a habitat with more than one flag', () => {
    it('lists each flag once, in numeric Flag ID order', async () => {
      serve(projectWithoutPostIntervention, ['FLAG10', 'FLAG7', 'FLAG10'])
      const $ = await get(areaId)

      expect(flagItems($)).toEqual([
        ORANGE_FLAG_TEXT.FLAG7,
        ORANGE_FLAG_TEXT.FLAG10
      ])
    })
  })

  describe('a habitat with no flags', () => {
    it.each([
      ['an empty list of flags', []],
      ['flags never worked out', undefined],
      ['only a flag the service has no text for', ['FLAG99']]
    ])('shows no panel for %s', async (_name, areaFlags) => {
      serve(projectWithoutPostIntervention, areaFlags)
      const $ = await get(areaId)

      expect($(FLAGS_PANEL)).toHaveLength(0)
      expect(
        $('h2').filter((_i, el) => $(el).text().trim() === 'Flags')
      ).toHaveLength(0)
    })

    it('shows no panel for a hedgerow', async () => {
      serve(projectWithoutPostIntervention, [])
      const $ = await get(hedgerowId)

      expect($(FLAGS_PANEL)).toHaveLength(0)
    })
  })

  describe('every unit type that can be flagged', () => {
    it.each([
      ['an individual tree', treeId],
      ['a watercourse', watercourseId]
    ])('shows the flags saved against %s', async (_name, featureId) => {
      serve(projectWithoutPostIntervention, [])
      const $ = await get(featureId)

      expect(flagItems($)).toEqual([ORANGE_FLAG_TEXT.FLAG7])
    })
  })

  describe('once post-intervention data is uploaded', () => {
    it('still shows the flags on the locked page', async () => {
      serve(projectWithPostIntervention, ['FLAG7', 'FLAG10'])
      const $ = await get(areaId)

      expect($('main form')).toHaveLength(0)
      expect(flagItems($)).toEqual([
        ORANGE_FLAG_TEXT.FLAG7,
        ORANGE_FLAG_TEXT.FLAG10
      ])
    })
  })

  describe('a watercourse with the Check lengths flag (BMD-1244 AC7)', () => {
    it('shows it as the only flag', async () => {
      serve(projectWithPostIntervention, [], ['FLAG11'])
      const $ = await get(watercourseId)

      expect(flagItems($)).toEqual([ORANGE_FLAG_TEXT.FLAG11])
    })

    it('shows it after the watercourse’s other flags', async () => {
      serve(projectWithPostIntervention, [], ['FLAG11', 'FLAG7'])
      const $ = await get(watercourseId)

      expect(flagItems($)).toEqual([
        ORANGE_FLAG_TEXT.FLAG7,
        ORANGE_FLAG_TEXT.FLAG11
      ])
    })
  })

  describe('a save that is refused', () => {
    let crumb

    beforeEach(async () => {
      serve(projectWithoutPostIntervention, ['FLAG7'])
      crumb = await primeCrumb(server)
    })

    afterEach(() => {
      vi.mocked(wreck.put).mockReset()
    })

    it('shows the saved flags, not ones for the values the user changed', async () => {
      const { statusCode, result } = await server.inject({
        method: 'POST',
        url: '/baseline-habitat-details',
        auth: authedAuth,
        headers: { cookie: crumb.cookie },
        payload: {
          projectId,
          featureId: areaId,
          habitatRef: 'A1',
          broadHabitat: 'Grassland',
          habitatType: 'Modified grassland',
          // A condition that would raise no flag, kept on a refused save.
          condition: 'Good',
          comment: 'x'.repeat(MAX_COMMENT_LENGTH + 1),
          crumb: crumb.token
        }
      })
      const $ = load(result)

      expect(statusCode).toBe(statusCodes.badRequest)
      expect(wreck.put).not.toHaveBeenCalled()
      expect($('select#condition option[selected]').val()).toBe('Good')
      expect(flagItems($)).toEqual([ORANGE_FLAG_TEXT.FLAG7])
    })
  })
})
