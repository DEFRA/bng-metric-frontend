import Boom from '@hapi/boom'
import { all, parseHtml, text } from '../test-helpers/parse-html.js'

import { createServer } from '../server.js'
import { statusCodes } from '../common/constants.js'
import { ORANGE_FLAG_TEXT } from '../common/helpers/orange-flags.js'
import { wreck } from '../common/helpers/wreck-client.js'
import { primeCrumb } from '../common/test-helpers/csrf.js'
import { serviceTemplateProject } from '../common/test-helpers/service-template-projects/index.js'
import {
  featureId,
  mockFeature,
  projectId,
  projectWithBaselinePayload
} from './controller-test-helpers.js'
import {
  createdAreaFeature,
  enhancedAreaFeature
} from './created-area-test-fixtures.js'
import {
  createdHedgerowFeature,
  enhancedHedgerowFeature
} from './created-hedgerow-test-fixtures.js'
import {
  createdWatercourseFeature,
  enhancedWatercourseFeature
} from './created-watercourse-test-fixtures.js'
import {
  _resetCreatedAreaReferenceCache,
  createdAreaValues
} from './created-area-edit.js'

vi.mock('../common/helpers/wreck-client.js', () => ({
  wreck: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    put: vi.fn(),
    delete: vi.fn()
  }
}))

const auth = {
  strategy: 'session',
  credentials: {
    sub: 'test-user',
    email: 'test@example.com',
    roles: ['aaa-bbb:bng completer:3']
  }
}

const FLAGS_PANEL = '[data-testid="habitat-flags"]'
const DETAILS_HEADING = 'Post-intervention habitat details'

const retainedAreaFeature = {
  featureId,
  ref: 'P-R',
  retentionCategory: 'Retained',
  sizeSquareMetres: 25000,
  units: 2.5,
  proposed: {
    broadType: 'Grassland',
    type: 'Modified grassland',
    condition: 'Fairly Good',
    distinctiveness: 'Low',
    distinctivenessScore: 2
  }
}

/** Serve the feature as `type`, with its saved flags set to `orangeFlags`. */
function serve(type, feature, orangeFlags) {
  mockFeature(
    { type, feature: { ...structuredClone(feature), orangeFlags } },
    projectWithBaselinePayload
  )
}

/** The text of each item in the flags panel, in page order. */
function flagItems(document) {
  return all(document, `${FLAGS_PANEL} li`).map((el) => el.textContent.trim())
}

function headings(document) {
  return all(document, 'h1, h2').map((el) => el.textContent.trim())
}

describe('#postInterventionHabitatDetails - flags', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  beforeEach(() => {
    _resetCreatedAreaReferenceCache()
  })

  afterEach(() => {
    vi.mocked(wreck.get).mockReset()
    vi.mocked(wreck.put).mockReset()
  })

  const get = async () => {
    const { statusCode, result } = await server.inject({
      method: 'GET',
      url: `/post-intervention-habitat-details?featureId=${featureId}&projectId=${projectId}`,
      auth
    })
    expect(statusCode).toBe(statusCodes.ok)
    return parseHtml(result)
  }

  describe('a Created habitat with one flag', () => {
    beforeEach(() => {
      serve('habitat', createdAreaFeature, ['FLAG3'])
    })

    it('shows a Flags panel listing the flag’s text', async () => {
      const document = await get()
      const panels = all(document, FLAGS_PANEL)
      const [panel] = panels

      expect(panels).toHaveLength(1)
      expect(panels.some((el) => el.classList.contains('app-flags-card'))).toBe(
        true
      )
      expect(text(panel, ':scope > h2.govuk-heading-m').trim()).toBe('Flags')
      expect(flagItems(document)).toEqual([ORANGE_FLAG_TEXT.FLAG3])
    })

    it('puts the panel below the page heading and above the details section', async () => {
      const document = await get()
      const order = headings(document)

      expect(order.indexOf('Flags')).toBeGreaterThan(order.indexOf('P-1'))
      expect(order.indexOf('Flags')).toBeLessThan(
        order.indexOf(DETAILS_HEADING)
      )
    })

    it('shows the flag as plain text: no link, icon or control', async () => {
      const document = await get()

      expect(
        all(document, FLAGS_PANEL).flatMap((panel) =>
          all(panel, 'a, button, input, svg, img')
        )
      ).toHaveLength(0)
    })

    it('leaves the edit form as it was', async () => {
      const document = await get()

      expect(all(document, 'form#created-area-details-form')).toHaveLength(1)
      expect(all(document, `form ${FLAGS_PANEL}`)).toHaveLength(0)
    })
  })

  describe('a Created or Enhanced habitat of each unit type with more than one flag', () => {
    it.each([
      ['a Created area habitat', 'habitat', createdAreaFeature],
      ['an Enhanced area habitat', 'habitat', enhancedAreaFeature],
      ['a Created hedgerow', 'hedgerow', createdHedgerowFeature],
      ['an Enhanced hedgerow', 'hedgerow', enhancedHedgerowFeature],
      ['a Created watercourse', 'watercourse', createdWatercourseFeature],
      ['an Enhanced watercourse', 'watercourse', enhancedWatercourseFeature]
    ])(
      'lists each flag once, in numeric Flag ID order, for %s',
      async (_name, type, feature) => {
        serve(type, feature, ['FLAG10', 'FLAG9', 'FLAG10', 'FLAG1'])
        const document = await get()

        expect(flagItems(document)).toEqual([
          ORANGE_FLAG_TEXT.FLAG1,
          ORANGE_FLAG_TEXT.FLAG9,
          ORANGE_FLAG_TEXT.FLAG10
        ])
      }
    )
  })

  describe('a Created habitat with no flags', () => {
    it.each([
      ['an empty list of flags', []],
      ['flags never worked out', undefined],
      ['only a flag the service has no text for', ['FLAG99']]
    ])('shows no panel for %s', async (_name, orangeFlags) => {
      serve('habitat', createdAreaFeature, orangeFlags)
      const document = await get()

      expect(all(document, FLAGS_PANEL)).toHaveLength(0)
      expect(headings(document)).not.toContain('Flags')
      expect(headings(document)).toContain(DETAILS_HEADING)
    })
  })

  describe('a Retained habitat', () => {
    it('shows no panel, even with flags saved against it', async () => {
      serve('habitat', retainedAreaFeature, ['FLAG7'])
      const document = await get()

      expect(all(document, FLAGS_PANEL)).toHaveLength(0)
      expect(headings(document)).not.toContain('Flags')
      expect(headings(document)).toContain(DETAILS_HEADING)
    })
  })

  describe('a vertical area habitat, shown read-only whatever its intervention', () => {
    /** Serve the template project's vertical habitat `ref` with these flags. */
    function serveVertical(ref, orangeFlags) {
      const body = serviceTemplateProject('twoStages')
      const feature = body.project.postIntervention.verticalHabitats.find(
        (f) => f.ref === ref
      )
      mockFeature(
        { type: 'verticalHabitat', feature: { ...feature, orangeFlags } },
        { payload: body }
      )
    }

    it.each([
      ['an Enhanced', 'V002'],
      ['a Created', 'V003']
    ])(
      'shows the flags saved against %s one above the first section',
      async (_name, ref) => {
        serveVertical(ref, ['FLAG10', 'FLAG8'])
        const document = await get()
        const order = headings(document)

        expect(flagItems(document)).toEqual([
          ORANGE_FLAG_TEXT.FLAG8,
          ORANGE_FLAG_TEXT.FLAG10
        ])
        expect(order.indexOf('Flags')).toBeLessThan(
          order.indexOf(DETAILS_HEADING)
        )
      }
    )

    it('shows no panel for a Retained one, even with flags saved against it', async () => {
      serveVertical('V001', ['FLAG7'])
      const document = await get()

      expect(all(document, FLAGS_PANEL)).toHaveLength(0)
    })
  })

  describe('an Enhanced habitat shown read-only', () => {
    it('shows its flags above the first section', async () => {
      serve('hedgerow', enhancedHedgerowFeature, ['FLAG5'])
      const answer = wreck.get.getMockImplementation()
      vi.mocked(wreck.get).mockImplementation((url) =>
        url.includes('/reference/hedgerow-enhancement')
          ? Promise.reject(Boom.notFound())
          : answer(url)
      )
      const document = await get()
      const order = headings(document)

      expect(all(document, 'main form')).toHaveLength(0)
      expect(flagItems(document)).toEqual([ORANGE_FLAG_TEXT.FLAG5])
      expect(order.indexOf('Flags')).toBeLessThan(
        order.indexOf(DETAILS_HEADING)
      )
    })
  })

  describe('a save that is refused', () => {
    it('shows the saved flags, not ones for the values the user changed', async () => {
      serve('habitat', createdAreaFeature, ['FLAG3'])
      const { token, cookie } = await primeCrumb(server)
      const { result } = await server.inject({
        method: 'POST',
        url: '/post-intervention-habitat-details',
        auth,
        headers: { cookie },
        payload: {
          projectId,
          featureId,
          ...createdAreaValues(createdAreaFeature),
          // A blank reference is refused before anything is saved.
          ref: '',
          advanceYears: '5',
          crumb: token
        }
      })
      const document = parseHtml(result)

      expect(wreck.put).not.toHaveBeenCalled()
      expect(all(document, '.govuk-error-summary')).toHaveLength(1)
      expect(flagItems(document)).toEqual([ORANGE_FLAG_TEXT.FLAG3])
    })
  })
})
