import Boom from '@hapi/boom'
import { buildPostInterventionHabitatGrid } from '../common/helpers/post-intervention-habitat-grid.js'
import { wreck } from '../common/helpers/wreck-client.js'
import { createServer } from '../server.js'
import { primeCrumb } from '../common/test-helpers/csrf.js'
import {
  baselineFeatureId,
  projectWithBaselinePayload,
  createMockH,
  featureId,
  mockFeature,
  projectId
} from './controller-test-helpers.js'
import {
  createdAreaFeature,
  creationReference
} from './created-area-test-fixtures.js'
import {
  createdAreaValues,
  validateCreatedArea,
  loadCreatedAreaReference,
  _resetCreatedAreaReferenceCache
} from './created-area-edit.js'
import { getController, postController } from './controller.js'

vi.mock('../common/helpers/wreck-client.js', () => ({
  wreck: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    put: vi.fn(),
    delete: vi.fn()
  }
}))

beforeEach(() => _resetCreatedAreaReferenceCache())

const values = createdAreaValues(createdAreaFeature)
const request = (overrides = {}) => ({
  payload: { projectId, featureId, ...values, ...overrides }
})

describe('Created area controller', () => {
  beforeEach(() => {
    mockFeature({
      type: 'habitat',
      feature: structuredClone(createdAreaFeature)
    })
    vi.mocked(wreck.put).mockResolvedValue({
      res: { statusCode: 200 },
      payload: {}
    })
  })

  test('loads the editable page with saved selections', async () => {
    const h = createMockH()
    await getController.handler({ query: { projectId, featureId } }, h)
    expect(h.view).toHaveBeenCalledWith(
      'habitat-details/pi-habitat-details-created-edit',
      expect.objectContaining({
        formAction: '/post-intervention-habitat-details',
        values,
        habitatUnitsDisplay: '11.68',
        interventionDisplay: 'Created',
        cancelHref: `/projects/${projectId}/area-post-intervention`
      })
    )
    expect(wreck.put).not.toHaveBeenCalled()
  })

  test.each([
    ['Low', 'Low'],
    ['High', 'High']
  ])(
    'preselects and saves the significance %s on an incomplete row',
    async (strategicSignificance, expected) => {
      mockFeature({
        type: 'habitat',
        feature: {
          ...structuredClone(createdAreaFeature),
          units: null,
          status: 'Incomplete',
          proposed: {
            ...createdAreaFeature.proposed,
            condition: null,
            advanceYears: null,
            strategicSignificanceCategory: null,
            strategicSignificanceScore: null,
            strategicSignificance
          }
        }
      })
      const h = createMockH()
      await getController.handler({ query: { projectId, featureId } }, h)
      const vm = h.view.mock.calls[0][1]
      expect(vm.values.strategicSignificance).toBe(expected)
      expect(vm.fields.strategicSignificance.items).toContainEqual(
        expect.objectContaining({ value: expected, selected: true })
      )
      expect(vm.fields.strategicSignificance.hint).not.toContain(
        'not available'
      )
      expect(vm.habitatUnitsDisplay).toBe('0.00')

      // Submit the prefilled form without touching significance or missing fields.
      await postController.handler(
        { payload: { projectId, featureId, ...vm.values, ref: 'Renamed' } },
        h
      )
      expect(JSON.parse(wreck.put.mock.calls[0][1].payload)).toMatchObject({
        ref: 'Renamed',
        strategicSignificance: expected,
        condition: null,
        advanceYears: null
      })
      expect(h.redirect).toHaveBeenCalled()
    }
  )

  test.each([
    ['Medium', 'Medium'],
    [
      'Location ecologically desirable but not in local strategy',
      'Location ecologically desirable but not in local strategy'
    ],
    ['Unknown', 'Unknown'],
    [42, 42],
    [null, ''],
    ['', '']
  ])(
    'keeps unsupported or blank significance %s unchanged',
    (raw, expected) => {
      expect(
        createdAreaValues({
          proposed: {
            strategicSignificanceCategory: null,
            strategicSignificance: raw
          }
        }).strategicSignificance
      ).toBe(expected)
    }
  )

  test('prefers the saved category, including an explicit clear, over raw significance', () => {
    for (const category of ['Low', 'High', '']) {
      expect(
        createdAreaValues({
          proposed: {
            strategicSignificanceCategory: category,
            strategicSignificance: 'Formally identified in local strategy'
          }
        }).strategicSignificance
      ).toBe(category)
    }
  })

  // A Created area habitat links to no baseline, though one shares its ref.
  test('shows no baseline link, and goes back to the row on the list, on GET and validation redisplay', async () => {
    mockFeature(
      { type: 'habitat', feature: structuredClone(createdAreaFeature) },
      projectWithBaselinePayload
    )
    const returnUrl = `/projects/${projectId}/area-post-intervention#created`
    const rowHref = `/projects/${projectId}/area-post-intervention#habitat-row-${featureId}`
    const h = createMockH()
    await getController.handler(
      { query: { projectId, featureId, returnUrl } },
      h
    )
    await postController.handler(request({ returnUrl, ref: ' ' }), h)
    for (const [, vm] of h.view.mock.calls) {
      expect(vm).toMatchObject({
        viewBaselineHref: null,
        backHref: rowHref,
        cancelHref: rowHref,
        returnUrl
      })
    }
    expect(wreck.put).not.toHaveBeenCalled()
  })

  test.each([
    [
      `/projects/${projectId}/area-post-intervention`,
      `/projects/${projectId}/area-post-intervention#habitat-row-${featureId}`
    ],
    [
      `/projects/${projectId}/area-post-intervention#created`,
      `/projects/${projectId}/area-post-intervention#habitat-row-${featureId}`
    ],
    [
      `/projects/${projectId}/flags`,
      `/projects/${projectId}/area-post-intervention`
    ],
    ['https://evil.example', `/projects/${projectId}/area-post-intervention`],
    ['//evil.example', `/projects/${projectId}/area-post-intervention`],
    [
      `/projects/${projectId}/hedgerow-post-intervention`,
      `/projects/${projectId}/area-post-intervention`
    ]
  ])('saves to the validated return URL %s', async (returnUrl, expected) => {
    const h = createMockH()
    await postController.handler(request({ returnUrl }), h)
    expect(h.redirect).toHaveBeenCalledWith(expected)
  })

  test('rejects a reference over the Unicode character limit without saving', async () => {
    const h = createMockH()
    await postController.handler(request({ ref: 'x'.repeat(100) }), h)
    expect(wreck.put).not.toHaveBeenCalled()
    expect(h.view.mock.calls[0][1].errors.ref).toEqual({
      summary: 'Enter a habitat reference of 99 characters or fewer.',
      inline: 'Enter a habitat reference of 99 characters or fewer.'
    })
    expect(h.view.mock.calls[0][1].referenceHint).toBeNull()
    expect(h.view.mock.calls[0][1].errorList[0]).toEqual({
      href: '#ref',
      text: h.view.mock.calls[0][1].errors.ref.summary
    })
    expect(
      validateCreatedArea(
        { ...values, ref: '\u{1F33F}'.repeat(99) },
        creationReference
      )
    ).toEqual({})
  })

  test.each([baselineFeatureId, null])(
    'shows no baseline link for a Created area habitat that names a parent (%s)',
    async (parentFeatureId) => {
      mockFeature(
        {
          type: 'habitat',
          feature: {
            ...createdAreaFeature,
            ref: parentFeatureId ? 'Changed reference' : 'P-1',
            parentFeatureId
          }
        },
        projectWithBaselinePayload
      )
      const h = createMockH()
      await getController.handler({ query: { projectId, featureId } }, h)
      await postController.handler(request({ ref: ' ' }), h)
      for (const [, vm] of h.view.mock.calls) {
        expect(vm.viewBaselineHref).toBeNull()
      }
    }
  )

  test('saves all editable values and redirects to the area list', async () => {
    const h = createMockH()
    await postController.handler(
      request({
        ref: '  New reference  ',
        advanceYears: '0',
        delayYears: '30+'
      }),
      h
    )
    expect(wreck.put).toHaveBeenCalledWith(
      expect.stringContaining(`/post-intervention/habitats/${featureId}`),
      expect.objectContaining({
        payload: JSON.stringify({
          ref: 'New reference',
          broadType: 'Grassland',
          habitatType: 'Modified grassland',
          condition: 'Good',
          strategicSignificance: 'Low',
          advanceYears: '0',
          delayYears: '30+'
        })
      })
    )
    expect(h.redirect).toHaveBeenCalledWith(
      `/projects/${projectId}/area-post-intervention`
    )
  })

  test.each(['advanceYears', 'delayYears'])(
    'keeps saved 30+ %s visible on the list',
    async (field) => {
      await postController.handler(request({ [field]: '30+' }), createMockH())
      const saved = JSON.parse(wreck.put.mock.calls[0][1].payload)
      const grid = buildPostInterventionHabitatGrid({
        features: [
          {
            ...createdAreaFeature,
            proposed: {
              ...createdAreaFeature.proposed,
              ...saved,
              [field]: 30,
              [`${field}Is30Plus`]: true
            }
          }
        ],
        projectId,
        interventionType: 'Created',
        readSize: (feature) => feature.sizeSquareMetres,
        formatSize: String,
        formatSizeTotal: String
      })
      const label = field === 'advanceYears' ? 'Advance' : 'Delay'
      const column = grid.columns.findIndex((c) => c.text === label)
      expect(grid.habitatRows[0][column].text).toBe('30+ years')
    }
  )

  // The PO's ruling (BMD-1046 testing): a stored value the list does not
  // offer is not shown or kept, so it shows the default option and a save
  // clears it.
  test.each([2.5, 31])(
    'shows imported area timing %s as the default option, and a rename clears it',
    async (advanceYears) => {
      mockFeature({
        type: 'habitat',
        feature: {
          ...createdAreaFeature,
          proposed: {
            ...createdAreaFeature.proposed,
            advanceYears,
            finalTimeToTargetCondition: '4.5 years (0.8519)'
          }
        }
      })
      const h = createMockH()
      await getController.handler({ query: { projectId, featureId } }, h)
      const vm = h.view.mock.calls[0][1]
      expect(vm.values.advanceYears).toBe('')
      expect(
        vm.fields.advanceYears.items.find((item) => item.selected).value
      ).toBe('')
      expect(vm.fields.advanceYears.hint ?? '').not.toContain('imported')
      expect(vm.finalTimeToTargetDisplay).toBe('')
      await postController.handler(
        request({ ...vm.values, ref: 'Renamed area' }),
        h
      )
      const saved = JSON.parse(wreck.put.mock.calls[0][1].payload)
      expect(saved.ref).toBe('Renamed area')
      expect(saved.advanceYears).toBeNull()
    }
  )

  test('allows incomplete saves and sends null rather than default labels', async () => {
    await postController.handler(
      request({
        broadHabitat: '',
        habitatType: '',
        condition: '',
        strategicSignificance: '',
        advanceYears: '',
        delayYears: ''
      }),
      createMockH()
    )
    expect(JSON.parse(wreck.put.mock.calls[0][1].payload)).toEqual({
      ref: 'P-1',
      broadType: null,
      habitatType: null,
      condition: null,
      strategicSignificance: null,
      advanceYears: null,
      delayYears: null
    })
  })

  test('validation failures retain entered values and never save', async () => {
    const h = createMockH()
    await postController.handler(
      request({ ref: ' ', advanceYears: '2', delayYears: '3' }),
      h
    )
    expect(wreck.put).not.toHaveBeenCalled()
    expect(h.view).toHaveBeenCalledWith(
      'habitat-details/pi-habitat-details-created-edit',
      expect.objectContaining({
        values: expect.objectContaining({
          ref: ' ',
          advanceYears: '2',
          delayYears: '3'
        }),
        errorList: [
          {
            href: '#ref',
            text: 'You have entered an invalid habitat reference.'
          },
          {
            href: '#advanceYears',
            text: 'A habitat cannot be created both in advance and with a delay.'
          }
        ]
      })
    )
  })

  test('rejects malformed references and crafted cross-broad habitat choices', () => {
    expect(
      validateCreatedArea({ ...values, ref: '\uD800' }, creationReference)
    ).toHaveProperty('ref')
    expect(
      validateCreatedArea(
        { ...values, broadHabitat: 'Urban' },
        creationReference
      )
    ).toHaveProperty('habitatType')
    expect(
      validateCreatedArea({ ...values, ref: 'é 🌿' }, creationReference)
    ).toEqual({})
  })

  test('supports correcting dependent choices without JavaScript and orders errors by the page', async () => {
    const h = createMockH()
    await postController.handler(
      request({
        ref: ' ',
        broadHabitat: 'Urban',
        strategicSignificance: 'Unknown',
        advanceYears: '2',
        delayYears: '3'
      }),
      h
    )
    const vm = h.view.mock.calls[0][1]
    expect(vm.errorList.map((error) => error.href)).toEqual([
      '#ref',
      '#habitatType',
      '#strategicSignificance',
      '#condition',
      '#advanceYears'
    ])
    expect(vm.errors.habitatType.inline).toBe(
      'Choose a habitat type for the selected broad habitat'
    )
    expect(vm.errors.condition.inline).toBe(
      'Choose a target condition for the selected habitat type'
    )
    expect(vm.fields.habitatType.items).toContainEqual(
      expect.objectContaining({ value: 'Developed land; sealed surface' })
    )
    expect(
      Object.values(vm.fields).every(
        (field) => !field.hint?.includes('imported value')
      )
    ).toBe(true)
    expect(wreck.put).not.toHaveBeenCalled()

    await postController.handler(
      request({
        broadHabitat: 'Urban',
        habitatType: 'Developed land; sealed surface',
        condition: 'N/A - Other'
      }),
      h
    )
    expect(wreck.put).toHaveBeenCalledOnce()
    expect(h.redirect).toHaveBeenCalledWith(
      `/projects/${projectId}/area-post-intervention`
    )
  })

  test('preserves canonical display wording when a reference error redisplays unchanged calculations', async () => {
    mockFeature({
      type: 'habitat',
      feature: {
        ...structuredClone(createdAreaFeature),
        baseline: { condition: 'Poor' },
        proposed: {
          ...createdAreaFeature.proposed,
          standardTimeToTargetCondition: '7',
          finalTimeToTargetCondition: 'Saved final time label',
          difficultyMultiplier: 0.5
        }
      }
    })
    const h = createMockH()
    await getController.handler({ query: { projectId, featureId } }, h)
    await postController.handler(request({ ref: ' ' }), h)
    const initial = h.view.mock.calls[0][1]
    const redisplayed = h.view.mock.calls[1][1]
    expect(initial.standardTimeToTargetDisplay).toBe('Poor to Good - 7 years')
    for (const field of [
      'standardTimeToTargetDisplay',
      'finalTimeToTargetDisplay',
      'appliedDifficultyMultiplierDisplay'
    ]) {
      expect(redisplayed[field]).toBe(initial[field])
    }
    expect(wreck.put).not.toHaveBeenCalled()
  })

  test('shows an unavailable imported condition and timing as the default option with no imported-value hint, before and after a validation error', async () => {
    mockFeature({
      type: 'habitat',
      feature: {
        ...structuredClone(createdAreaFeature),
        proposed: {
          ...createdAreaFeature.proposed,
          condition: 'Fairly Poor',
          advanceYears: 2.5
        }
      }
    })
    const h = createMockH()
    await getController.handler({ query: { projectId, featureId } }, h)
    const loaded = h.view.mock.calls[0][1]
    expect(loaded.values).toMatchObject({ condition: '', advanceYears: '' })
    await postController.handler(
      request({ ref: ' ', condition: '', advanceYears: '' }),
      h
    )
    const redisplayed = h.view.mock.calls[1][1]
    for (const vm of [loaded, redisplayed]) {
      for (const field of ['condition', 'advanceYears']) {
        expect(vm.fields[field].items.find((item) => item.selected).value).toBe(
          ''
        )
        expect(vm.fields[field].hint ?? '').not.toContain('imported')
        expect(vm.fields[field].hint ?? '').not.toContain('Fairly Poor')
      }
    }
    expect(wreck.put).not.toHaveBeenCalled()
  })

  test('surfaces concurrent edit errors', async () => {
    vi.mocked(wreck.put).mockRejectedValue(Boom.conflict())
    await expect(
      postController.handler(request(), createMockH())
    ).rejects.toMatchObject({ output: { statusCode: 409 } })
  })
})

describe('Created area authenticated form', () => {
  let server
  const auth = {
    strategy: 'session',
    credentials: {
      sub: 'test-user',
      email: 'test@example.com',
      roles: ['aaa-bbb:bng completer:3']
    }
  }
  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })
  afterAll(async () => server.stop({ timeout: 0 }))
  beforeEach(() => {
    mockFeature({
      type: 'habitat',
      feature: structuredClone(createdAreaFeature)
    })
    vi.mocked(wreck.put).mockResolvedValue({
      res: { statusCode: 200 },
      payload: {}
    })
  })

  test('refuses an area save without broad habitat before loading reference data', async () => {
    const { token, cookie } = await primeCrumb(server)
    const payload = { ...request().payload, crumb: token }
    delete payload.broadHabitat
    const response = await server.inject({
      method: 'POST',
      url: '/post-intervention-habitat-details',
      auth,
      headers: { cookie },
      payload
    })
    expect(response.statusCode).toBe(400)
    await expect(
      postController.handler({ payload }, createMockH())
    ).rejects.toMatchObject({
      output: { statusCode: 400 },
      message: 'Broad habitat field is required for area edits'
    })
    expect(wreck.put).not.toHaveBeenCalled()
    expect(
      wreck.get.mock.calls.some(([url]) =>
        url.endsWith('/reference/area-creation')
      )
    ).toBe(false)
  })

  test.each([
    {},
    { hedgerow: { loadReference: 'x' } },
    { habitat: { buildBase: {} } }
  ])(
    'rejects malformed protected submissions without backend requests: %j',
    async (fields) => {
      const { token, cookie } = await primeCrumb(server)
      vi.mocked(wreck.get).mockClear()
      const response = await server.inject({
        method: 'POST',
        url: '/post-intervention-habitat-details',
        auth,
        headers: { cookie },
        payload: { ...fields, crumb: token }
      })
      expect(response.statusCode).toBe(400)
      expect(wreck.get).not.toHaveBeenCalled()
      expect(wreck.put).not.toHaveBeenCalled()
    }
  )

  test('rejects submission without a CSRF token', async () => {
    const response = await server.inject({
      method: 'POST',
      url: '/post-intervention-habitat-details',
      auth,
      payload: request().payload
    })
    expect(response.statusCode).toBe(403)
    expect(wreck.put).not.toHaveBeenCalled()
  })

  test('explains the limit without truncating a legacy imported reference on GET', async () => {
    const ref = 'x'.repeat(100)
    mockFeature({
      type: 'habitat',
      feature: { ...structuredClone(createdAreaFeature), ref }
    })
    const page = await server.inject({
      method: 'GET',
      url: `/post-intervention-habitat-details?projectId=${projectId}&featureId=${featureId}`,
      auth
    })
    expect(page.statusCode).toBe(200)
    expect(page.payload).toContain(`value="${ref}"`)
    expect(page.payload).toContain(
      'This imported reference exceeds 99 characters.'
    )
    expect(page.payload).toContain(
      'Shorten it to 99 characters or fewer before saving.'
    )
    expect(page.payload).toContain('aria-describedby="ref-hint"')
    expect(wreck.put).not.toHaveBeenCalled()
  })

  test('renders a legacy numeric reference as an editable string', async () => {
    mockFeature({
      type: 'habitat',
      feature: { ...structuredClone(createdAreaFeature), ref: 12 }
    })
    const page = await server.inject({
      method: 'GET',
      url: `/post-intervention-habitat-details?projectId=${projectId}&featureId=${featureId}`,
      auth
    })
    expect(page.statusCode).toBe(200)
    expect(page.payload).toContain('name="ref"')
    expect(page.payload).toContain('value="12"')
    expect(createdAreaValues({ ref: 12 }).ref).toBe('12')
    expect(wreck.put).not.toHaveBeenCalled()
  })

  test('shows the page again, naming the fields, when the backend refuses a habitat edit that sets a value the service does not accept', async () => {
    const stored = Boom.badData('stored value')
    stored.data = {
      res: { statusCode: 422 },
      payload: {
        statusCode: 422,
        error: 'Unprocessable Entity',
        message:
          'This edit sets a value the service does not accept (ref, proposed.condition, broadType).',
        code: 'STORED_VALUE_NOT_ALLOWED'
      }
    }
    vi.mocked(wreck.put).mockRejectedValue(stored)
    const { token, cookie } = await primeCrumb(server)
    const response = await server.inject({
      method: 'POST',
      url: '/post-intervention-habitat-details',
      auth,
      headers: { cookie },
      payload: { ...request().payload, crumb: token }
    })
    expect(response.statusCode).toBe(400)
    expect(response.payload).toMatch(/<title>\s*Error: /)
    expect(response.payload).toMatch(
      /govuk-error-summary__list">\s*<li>\s*The service cannot accept the habitat reference, proposed condition and broad habitat you saved\. Reload the page, check what you entered and save again\.\s*<\/li>/
    )
    expect(response.payload).not.toContain('govuk-input--error')
    expect(response.payload).toContain(`value="${values.ref}"`)
  })

  // An area habitat Created in its parent's own type is held by the backend
  // to the guide's steps for a habitat whose condition gets worse.
  test.each([
    [
      'degrade-worse-condition',
      'condition',
      'Choose a target condition lower than the baseline habitat&#39;s condition'
    ],
    [
      'degrade-advance-30-plus',
      'advanceYears',
      'Set the years in advance to 30+'
    ]
  ])(
    'shows the field to blame when the backend refuses the edit of a habitat whose condition gets worse (%s)',
    async (rule, field, wording) => {
      const refused = Boom.badData('does not follow the guide')
      refused.data = {
        res: { statusCode: 422 },
        payload: {
          statusCode: 422,
          error: 'Unprocessable Entity',
          message: `The habitat is its baseline habitat created again in its own type, so it must be in a lower condition and created 30+ years in advance, or put back after a delay (rule ${rule})`,
          code: 'HABITAT_DEGRADE_NOT_VALID',
          rule
        }
      }
      vi.mocked(wreck.put).mockRejectedValue(refused)
      const { token, cookie } = await primeCrumb(server)

      const response = await server.inject({
        method: 'POST',
        url: '/post-intervention-habitat-details',
        auth,
        headers: { cookie },
        payload: { ...request().payload, crumb: token }
      })

      expect(response.statusCode).toBe(422)
      expect(response.payload).toMatch(/<title>\s*Error: /)
      expect(response.payload).toContain(`href="#${field}"`)
      expect(response.payload).toContain(wording)
      expect(response.payload).toContain('cleared and put back')
      expect(response.payload).not.toContain('Newly Planted')
      expect(response.payload).toContain(`value="${values.ref}"`)
    }
  )

  // Opened from the Flags page or a bookmark, the form keeps that way in, so
  // Back, Cancel and Save all go to the top of the list, before and after a
  // validation failure.
  test.each([
    ['a bookmark', undefined, ''],
    [
      'the Flags page',
      `/projects/${projectId}/flags`,
      `/projects/${projectId}/flags`
    ]
  ])(
    'goes back to the top of the list from a page opened from %s',
    async (_entry, returnUrl, formReturnUrl) => {
      const listHref = `/projects/${projectId}/area-post-intervention`
      const query = new URLSearchParams({ projectId, featureId })
      if (returnUrl) {
        query.set('returnUrl', returnUrl)
      }
      const { token, cookie } = await primeCrumb(server)
      const submit = (overrides) =>
        server.inject({
          method: 'POST',
          url: '/post-intervention-habitat-details',
          auth,
          headers: { cookie },
          payload: { ...request(overrides).payload, crumb: token }
        })

      const page = await server.inject({
        method: 'GET',
        url: `/post-intervention-habitat-details?${query}`,
        auth,
        headers: { cookie }
      })
      const refused = await submit({ returnUrl: formReturnUrl, ref: ' ' })
      const saved = await submit({ returnUrl: formReturnUrl })

      for (const { payload } of [page, refused]) {
        expect(payload).toContain(`name="returnUrl" value="${formReturnUrl}"`)
        expect(payload).toContain(`href="${listHref}">Cancel`)
        expect(payload).not.toContain('#habitat-row-')
      }
      expect(saved.statusCode).toBe(302)
      expect(saved.headers.location).toBe(listHref)
    }
  )

  test('renders the CSRF token and saves a protected form submission', async () => {
    const { token, cookie } = await primeCrumb(server)
    const page = await server.inject({
      method: 'GET',
      url: `/post-intervention-habitat-details?projectId=${projectId}&featureId=${featureId}`,
      auth,
      headers: { cookie }
    })
    expect(page.statusCode).toBe(200)
    expect(page.payload).toContain(`name="crumb" value="${token}"`)
    const response = await server.inject({
      method: 'POST',
      url: '/post-intervention-habitat-details',
      auth,
      headers: { cookie },
      payload: { ...request().payload, crumb: token }
    })
    expect(response.statusCode).toBe(302)
    expect(response.headers.location).toBe(
      `/projects/${projectId}/area-post-intervention`
    )
  })
})

describe('Created area reference cache', () => {
  beforeEach(() => vi.clearAllMocks())

  test('coalesces concurrent loads and isolates callers from cached data', async () => {
    vi.mocked(wreck.get).mockResolvedValue({ payload: creationReference })
    const [first, second] = await Promise.all([
      loadCreatedAreaReference(),
      loadCreatedAreaReference()
    ])
    expect(wreck.get).toHaveBeenCalledOnce()
    expect(second).toEqual(creationReference)
    first.habitatTypes.length = 0
    first.timeMultipliers[0] = -1
    expect(await loadCreatedAreaReference()).toEqual(creationReference)
    expect(wreck.get).toHaveBeenCalledOnce()
  })

  test.each([500, 200])(
    'does not cache an invalid HTTP %s response',
    async (statusCode) => {
      vi.mocked(wreck.get)
        .mockResolvedValueOnce({
          res: { statusCode },
          payload: { message: 'unavailable' }
        })
        .mockResolvedValueOnce({ payload: creationReference })
      await expect(loadCreatedAreaReference()).rejects.toThrow(
        'Invalid area creation reference response'
      )
      await expect(loadCreatedAreaReference()).resolves.toEqual(
        creationReference
      )
      expect(wreck.get).toHaveBeenCalledTimes(2)
    }
  )

  test('retries after a failed reference request', async () => {
    const error = new Error('reference service unavailable')
    vi.mocked(wreck.get)
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce({ payload: creationReference })
    await expect(loadCreatedAreaReference()).rejects.toBe(error)
    await expect(loadCreatedAreaReference()).resolves.toEqual(creationReference)
    expect(wreck.get).toHaveBeenCalledTimes(2)
  })
})

test.each([undefined, 'area', 'unknown', '__proto__'])(
  'rejects an unknown Created reference kind instead of treating it as an area: %s',
  (featureType) => {
    expect(() =>
      validateCreatedArea(values, { ...creationReference, featureType })
    ).toThrow('Unsupported Created feature type:')
  }
)
