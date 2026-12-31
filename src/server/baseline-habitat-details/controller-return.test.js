import { createServer } from '../server.js'
import { statusCodes } from '../common/constants.js'
import { wreck } from '../common/helpers/wreck-client.js'
import { primeCrumb } from '../common/test-helpers/csrf.js'
import { _resetReferenceCache } from './controller.js'
import { all, parseHtml } from '../test-helpers/parse-html.js'

// Back and Cancel on a baseline habitat's details page go back to the page in
// the service the user opened it from: the one the link names in returnUrl,
// or else the referrer. Opened any other way, as from a bookmark, they go to
// the habitat's own list.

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

const projectId = 'aa0e8400-e29b-41d4-a716-446655440000'
const habitatId = 'aa0e8400-e29b-41d4-a716-446655440001'
const piFeatureId = 'aa0e8400-e29b-41d4-a716-446655440002'
const detailsPath = `/baseline-habitat-details?featureId=${habitatId}&projectId=${projectId}`
const habitatList = `/projects/${projectId}/area-baseline`

const habitat = {
  featureId: habitatId,
  ref: '12',
  type: 'Modified grassland',
  broadType: 'Grassland',
  distinctiveness: 'Low',
  distinctivenessScore: 2,
  condition: 'Good',
  sizeSquareMetres: 25000,
  units: 15
}

function routeWreck(path) {
  if (path.endsWith(`/projects/${projectId}/features/${habitatId}`)) {
    return { type: 'habitat', feature: habitat }
  }
  if (path.endsWith(`/projects/${projectId}`)) {
    return { project: { name: 'Greenfield Meadow Restoration' } }
  }
  if (path.endsWith('/reference/habitat-types-by-broad')) {
    return {
      Grassland: [
        {
          name: 'Modified grassland',
          distinctiveness: 'Low',
          distinctivenessScore: 2
        }
      ]
    }
  }
  if (path.includes('/reference/conditions')) {
    return [{ condition: 'Good', score: 3 }]
  }
  if (path.endsWith('/reference/trading-rules')) {
    return {}
  }
  return null
}

// The habitat's row on its own list, where a way back to that list goes.
const habitatRow = `${habitatList}#habitat-row-${habitatId}`

// The pages that link to a baseline habitat's details, and where Back and
// Cancel go when it is not the page itself.
const LINKING_PAGES = [
  ['the area habitats baseline list', habitatList, habitatRow],
  ['the hedgerows baseline list', `/projects/${projectId}/hedgerows-baseline`],
  [
    'the watercourses baseline list',
    `/projects/${projectId}/watercourses-baseline-summary`
  ],
  ['the Flags page', `/projects/${projectId}/flags`],
  [
    'a post-intervention habitat’s details',
    `/post-intervention-habitat-details?featureId=${piFeatureId}&projectId=${projectId}`
  ],
  [
    'a post-intervention habitat’s details opened from its list',
    `/post-intervention-habitat-details?featureId=${piFeatureId}&projectId=${projectId}&returnUrl=${encodeURIComponent(`/projects/${projectId}/area-post-intervention#habitats`)}`
  ]
]

const UNSAFE_RETURN_URLS = [
  ['another site', '//example.com/projects'],
  ['an absolute URL', 'https://example.com/projects'],
  ['a script', 'javascript:alert(1)'],
  ['a path with a backslash', '/\\example.com'],
  ['a path with a control character', '/\t/example.com'],
  ['the details page itself', detailsPath]
]

function backAndCancel(result) {
  const document = parseHtml(result)
  const [cancel] = all(document, 'a.govuk-link').filter(
    (el) => el.textContent.trim() === 'Cancel'
  )
  return {
    back: document.querySelector('a.govuk-back-link').getAttribute('href'),
    cancel: cancel.getAttribute('href'),
    carried: document
      .querySelector('main input[name="returnUrl"]')
      .getAttribute('value')
  }
}

describe('#baselineHabitatDetails - Back and Cancel', () => {
  let server
  let crumb

  const get = ({ returnUrl, referer } = {}) =>
    server.inject({
      method: 'GET',
      url:
        returnUrl === undefined
          ? detailsPath
          : `${detailsPath}&returnUrl=${encodeURIComponent(returnUrl)}`,
      headers: referer ? { host: 'localhost', referer } : {},
      auth
    })

  // A save refused for a blank reference, which shows the page again.
  const postRefused = (returnUrl) =>
    server.inject({
      method: 'POST',
      url: '/baseline-habitat-details',
      payload: {
        projectId,
        featureId: habitatId,
        habitatRef: ' ',
        broadHabitat: 'Grassland',
        habitatType: 'Modified grassland',
        condition: 'Good',
        returnUrl,
        crumb: crumb.token
      },
      headers: { cookie: crumb.cookie },
      auth
    })

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  beforeEach(async () => {
    _resetReferenceCache()
    vi.mocked(wreck.get).mockImplementation((path) => {
      const payload = routeWreck(path)
      return Promise.resolve({
        res: { statusCode: payload ? statusCodes.ok : statusCodes.notFound },
        payload
      })
    })
    crumb = await primeCrumb(server)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe.each(LINKING_PAGES)('opened from %s', (_label, page, wayBack) => {
    const back = wayBack ?? page

    test('AC1 and AC2: Back and Cancel go back to it', async () => {
      const { statusCode, result } = await get({ returnUrl: page })

      expect(statusCode).toBe(statusCodes.ok)
      expect(backAndCancel(result)).toEqual({
        back,
        cancel: back,
        carried: page
      })
    })

    test('Back and Cancel go back to it from the referrer when the link names no page', async () => {
      const { result } = await get({ referer: `http://localhost${page}` })

      expect(backAndCancel(result)).toEqual({
        back,
        cancel: back,
        carried: page
      })
    })

    test('Back and Cancel still go back to it after a refused save', async () => {
      const { statusCode, result } = await postRefused(page)

      expect(statusCode).toBe(statusCodes.badRequest)
      expect(backAndCancel(result)).toEqual({
        back,
        cancel: back,
        carried: page
      })
    })
  })

  test('goes back to the habitat’s row on its own list whatever fragment the link names', async () => {
    const { result } = await get({
      returnUrl: `${habitatList}#habitat-details`
    })

    expect(backAndCancel(result).back).toBe(habitatRow)
  })

  test('prefers the page the link names to the referrer', async () => {
    const named = `/projects/${projectId}/flags`
    const { result } = await get({
      returnUrl: named,
      referer: `http://localhost/projects/${projectId}/area-baseline`
    })

    expect(backAndCancel(result).back).toBe(named)
  })

  test('goes to the habitat’s own list when opened with no page to go back to, as from a bookmark', async () => {
    const { result } = await get()

    expect(backAndCancel(result)).toEqual({
      back: habitatList,
      cancel: habitatList,
      carried: ''
    })
  })

  test('ignores a referrer on another site', async () => {
    const { result } = await get({
      referer: `https://example.com/projects/${projectId}/flags`
    })

    expect(backAndCancel(result).back).toBe(habitatList)
  })

  test('ignores a referrer that is the details page itself', async () => {
    const { result } = await get({ referer: `http://localhost${detailsPath}` })

    expect(backAndCancel(result).back).toBe(habitatList)
  })

  describe('after a successful save', () => {
    const postSaved = (returnUrl) =>
      server.inject({
        method: 'POST',
        url: '/baseline-habitat-details',
        payload: {
          projectId,
          featureId: habitatId,
          broadHabitat: 'Grassland',
          habitatType: 'Modified grassland',
          condition: 'Good',
          ...(returnUrl === undefined ? {} : { returnUrl }),
          crumb: crumb.token
        },
        headers: { cookie: crumb.cookie },
        auth
      })

    beforeEach(() => {
      vi.mocked(wreck.put).mockResolvedValue({
        res: { statusCode: statusCodes.ok },
        payload: { type: 'habitat', feature: habitat }
      })
    })

    test('goes to the habitat’s row on its list when opened from the list', async () => {
      const { statusCode, headers } = await postSaved(habitatList)

      expect(statusCode).toBe(statusCodes.redirect)
      expect(headers.location).toBe(habitatRow)
    })

    test.each([
      ['the Flags page', `/projects/${projectId}/flags`],
      [
        'a post-intervention habitat’s details',
        `/post-intervention-habitat-details?featureId=${piFeatureId}&projectId=${projectId}`
      ],
      ['another site', `//example.com${habitatList}`],
      ['no page', undefined]
    ])(
      'goes to the top of the habitat’s list when opened from %s',
      async (_label, returnUrl) => {
        const { headers } = await postSaved(returnUrl)

        expect(headers.location).toBe(habitatList)
      }
    )
  })

  describe.each(UNSAFE_RETURN_URLS)(
    'given a returnUrl to %s',
    (_label, bad) => {
      test('ignores it, falling back to the referrer', async () => {
        const referred = `/projects/${projectId}/flags`
        const { result } = await get({
          returnUrl: bad,
          referer: `http://localhost${referred}`
        })

        expect(backAndCancel(result).back).toBe(referred)
      })

      test('ignores it after a refused save, falling back to the habitat’s own list', async () => {
        const { result } = await postRefused(bad)

        expect(backAndCancel(result)).toEqual({
          back: habitatList,
          cancel: habitatList,
          carried: ''
        })
      })
    }
  )
})
