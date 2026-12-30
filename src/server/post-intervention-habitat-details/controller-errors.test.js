import Boom from '@hapi/boom'
import { all, parseHtml, text } from '../test-helpers/parse-html.js'

import { createServer } from '../server.js'
import { statusCodes } from '../common/constants.js'
import { ORANGE_FLAG_TEXT } from '../common/helpers/orange-flags.js'
import { wreck } from '../common/helpers/wreck-client.js'
import { primeCrumb } from '../common/test-helpers/csrf.js'
import {
  featureId,
  mockFeature,
  projectId,
  projectWithBaselinePayload
} from './controller-test-helpers.js'
import { enhancedAreaFeature } from './created-area-test-fixtures.js'
import { enhancedHedgerowFeature } from './created-hedgerow-test-fixtures.js'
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

const ERRORS_PANEL = '[data-testid="habitat-errors"]'
const FLAGS_PANEL = '[data-testid="habitat-flags"]'
const ERRORS_HEADING = 'Invalid enhancement'
const DETAILS_HEADING = 'Post-intervention habitat details'
const UNIT_LOSS =
  'Post-intervention units for this watercourse are lower than its baseline units, making the enhancement invalid. You must fix this before submitting your metric.'

const retainedWatercourseFeature = {
  ...structuredClone(createdWatercourseFeature),
  ref: 'W-R',
  retentionCategory: 'Retained'
}

/**
 * Serve the feature as `type`, with its saved unit loss error set to
 * `enhancementUnitLoss` and its saved flags to `orangeFlags`.
 */
function serve(type, feature, { enhancementUnitLoss, orangeFlags } = {}) {
  mockFeature(
    {
      type,
      feature: { ...structuredClone(feature), enhancementUnitLoss, orangeFlags }
    },
    projectWithBaselinePayload
  )
}

/** The text of each item in the errors panel, in page order. */
function errorItems(document) {
  return all(document, `${ERRORS_PANEL} li`).map((el) => el.textContent.trim())
}

function headings(document) {
  return all(document, 'h1, h2').map((el) => el.textContent.trim())
}

describe('#postInterventionHabitatDetails - errors', () => {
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

  describe('an Enhanced watercourse with a unit loss error', () => {
    it('shows an Errors panel, drawn as the Flags panel with a red bar, listing the error', async () => {
      serve('watercourse', enhancedWatercourseFeature, {
        enhancementUnitLoss: true
      })
      const document = await get()
      const panels = all(document, ERRORS_PANEL)
      const [panel] = panels

      expect(panels).toHaveLength(1)
      expect(panels.some((el) => el.classList.contains('app-flags-card'))).toBe(
        true
      )
      expect(
        panels.some((el) => el.classList.contains('app-flags-card--error'))
      ).toBe(true)
      expect(text(panel, ':scope > h2.govuk-heading-m').trim()).toBe(
        ERRORS_HEADING
      )
      expect(errorItems(document)).toEqual([UNIT_LOSS])
    })

    it('shows the error as plain text: no link, icon or control', async () => {
      serve('watercourse', enhancedWatercourseFeature, {
        enhancementUnitLoss: true
      })
      const document = await get()

      expect(
        all(document, ERRORS_PANEL).flatMap((panel) =>
          all(panel, 'a, button, input, svg, img')
        )
      ).toHaveLength(0)
    })

    it('puts the panel directly above the Flags panel when the habitat has flags', async () => {
      serve('watercourse', enhancedWatercourseFeature, {
        enhancementUnitLoss: true,
        orangeFlags: ['FLAG10']
      })
      const document = await get()
      const order = headings(document)

      expect(text(document, `${FLAGS_PANEL} li`).trim()).toBe(
        ORANGE_FLAG_TEXT.FLAG10
      )
      expect(order.indexOf(ERRORS_HEADING)).toBeGreaterThan(
        order.indexOf('WC-E')
      )
      expect(order.indexOf('Flags')).toBe(order.indexOf(ERRORS_HEADING) + 1)
      expect(
        all(document, ERRORS_PANEL).some((panel) =>
          panel.nextElementSibling?.matches(FLAGS_PANEL)
        )
      ).toBe(true)
    })

    it('puts the panel directly above the details section when the habitat has no flags', async () => {
      serve('watercourse', enhancedWatercourseFeature, {
        enhancementUnitLoss: true,
        orangeFlags: []
      })
      const document = await get()
      const order = headings(document)

      expect(all(document, FLAGS_PANEL)).toHaveLength(0)
      expect(order.indexOf(ERRORS_HEADING)).toBeGreaterThan(
        order.indexOf('WC-E')
      )
      expect(order.indexOf(DETAILS_HEADING)).toBe(
        order.indexOf(ERRORS_HEADING) + 1
      )
    })

    it('leaves the edit form and its Save button as they were', async () => {
      serve('watercourse', enhancedWatercourseFeature, {
        enhancementUnitLoss: true
      })
      const document = await get()

      expect(all(document, 'form#created-area-details-form')).toHaveLength(1)
      expect(all(document, `form ${ERRORS_PANEL}`)).toHaveLength(0)
      expect(
        all(document, 'form#created-area-details-form button').filter(
          (el) => el.textContent.trim() === 'Save'
        )[0].disabled
      ).toBeFalsy()
      expect(wreck.put).not.toHaveBeenCalled()
    })

    it('shows the panel on the read-only page, when the habitat cannot be edited yet', async () => {
      serve('watercourse', enhancedWatercourseFeature, {
        enhancementUnitLoss: true
      })
      const answer = wreck.get.getMockImplementation()
      vi.mocked(wreck.get).mockImplementation((url) =>
        url.includes('/reference/watercourse-enhancement')
          ? Promise.reject(Boom.notFound())
          : answer(url)
      )
      const document = await get()
      const order = headings(document)

      expect(all(document, 'main form')).toHaveLength(0)
      expect(errorItems(document)).toEqual([UNIT_LOSS])
      expect(order.indexOf(ERRORS_HEADING)).toBeLessThan(
        order.indexOf(DETAILS_HEADING)
      )
    })
  })

  describe('a habitat with no unit loss error', () => {
    it.each([
      ['an Enhanced watercourse with no loss', false],
      ['an Enhanced watercourse whose loss was never worked out', undefined]
    ])('shows no Errors panel for %s', async (_name, enhancementUnitLoss) => {
      serve('watercourse', enhancedWatercourseFeature, {
        enhancementUnitLoss,
        orangeFlags: ['FLAG10']
      })
      const document = await get()

      expect(all(document, ERRORS_PANEL)).toHaveLength(0)
      expect(headings(document)).not.toContain(ERRORS_HEADING)
      expect(all(document, FLAGS_PANEL)).toHaveLength(1)
    })

    it.each([
      ['a Created watercourse', 'watercourse', createdWatercourseFeature],
      ['a Retained watercourse', 'watercourse', retainedWatercourseFeature],
      ['an Enhanced area habitat', 'habitat', enhancedAreaFeature],
      ['an Enhanced hedgerow', 'hedgerow', enhancedHedgerowFeature]
    ])(
      'shows no Errors panel for %s, whatever its field says',
      async (_name, type, feature) => {
        serve(type, feature, { enhancementUnitLoss: true })
        const document = await get()

        expect(all(document, ERRORS_PANEL)).toHaveLength(0)
        expect(headings(document)).not.toContain(ERRORS_HEADING)
        expect(headings(document)).toContain(DETAILS_HEADING)
      }
    )
  })

  describe('a save that is refused', () => {
    it('shows the saved error, not one for the values the user changed', async () => {
      serve('watercourse', enhancedWatercourseFeature, {
        enhancementUnitLoss: true
      })
      const { token, cookie } = await primeCrumb(server)
      const { broadHabitat: _none, ...values } = createdAreaValues(
        enhancedWatercourseFeature
      )
      const { result } = await server.inject({
        method: 'POST',
        url: '/post-intervention-habitat-details',
        auth,
        headers: { cookie },
        payload: {
          projectId,
          featureId,
          comment: '',
          ...values,
          // A blank reference is refused before anything is saved.
          ref: '',
          crumb: token
        }
      })
      const document = parseHtml(result)

      expect(wreck.put).not.toHaveBeenCalled()
      expect(all(document, '.govuk-error-summary')).toHaveLength(1)
      expect(errorItems(document)).toEqual([UNIT_LOSS])
    })

    // BMD-568: the cookie banner on the refused save's page returns to this
    // habitat's details, which need its identifiers to open.
    const refusedSave = async (headers = {}) => {
      serve('watercourse', enhancedWatercourseFeature, {
        enhancementUnitLoss: true
      })
      const { token, cookie } = await primeCrumb(server)
      const { broadHabitat: _none, ...values } = createdAreaValues(
        enhancedWatercourseFeature
      )
      const { result } = await server.inject({
        method: 'POST',
        url: '/post-intervention-habitat-details',
        auth,
        headers: { ...headers, cookie },
        payload: { projectId, featureId, ...values, ref: '', crumb: token }
      })
      return parseHtml(result)
    }
    const bannerReturnUrl = (document) =>
      document.querySelector(
        '[data-cookie-banner-form] input[name="returnUrl"]'
      ).value

    it('has the cookie banner return to the details page the form was on', async () => {
      const page = `/post-intervention-habitat-details?featureId=${featureId}&projectId=${projectId}&returnUrl=%2Fflags`
      const document = await refusedSave({
        host: 'calculate.example',
        referer: `https://calculate.example${page}`
      })

      expect(bannerReturnUrl(document)).toBe(page)
      expect(
        document.querySelector('[data-cookie-banner-hide]').getAttribute('href')
      ).toBe(page)
    })

    it.each([
      ['no referrer', {}],
      [
        'a referrer on another site',
        {
          referer: `https://other.example/post-intervention-habitat-details?featureId=x`
        }
      ],
      [
        'a referrer for another page',
        {
          host: 'calculate.example',
          referer: 'https://calculate.example/flags'
        }
      ]
    ])(
      'has the cookie banner return to the habitat posted, with %s',
      async (_, headers) => {
        const document = await refusedSave(headers)

        expect(bannerReturnUrl(document)).toBe(
          `/post-intervention-habitat-details?projectId=${projectId}&featureId=${featureId}`
        )
      }
    )
  })
})
