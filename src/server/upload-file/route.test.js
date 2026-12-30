import { createServer } from '../server.js'
import { all, parseHtml, text } from '../test-helpers/parse-html.js'
import { primeCrumb } from '../common/test-helpers/csrf.js'
import { wreck } from '../common/helpers/wreck-client.js'
import { FILE_TYPES, SELECT_FILE_TYPE_ERROR } from './controller.js'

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
const ROUTE = `/projects/${PROJECT_ID}/upload-file`
const PROJECT_SUMMARY = `/projects/${PROJECT_ID}/project-summary`
const AUTH = {
  strategy: 'session',
  credentials: {
    sub: 'test-user',
    email: 'test@example.com',
    roles: ['relationship:bng completer:3']
  }
}

function mockProject(project = {}) {
  vi.mocked(wreck.get).mockResolvedValue({
    res: { statusCode: 200 },
    payload: { project: { name: 'Habitat project', ...project } }
  })
}

describe('upload file routes', () => {
  let server
  let crumb

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
    crumb = await primeCrumb(server)
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  beforeEach(() => {
    vi.clearAllMocks()
    mockProject()
  })

  test.each(['baseline-habitat-list', 'post-intervention-habitat-list'])(
    'does not register the retired %s page',
    async (page) => {
      const response = await server.inject({
        method: 'GET',
        url: `/projects/${PROJECT_ID}/${page}`,
        auth: AUTH
      })
      expect(response.statusCode).toBe(404)
    }
  )

  test('blocks a request without a usable authenticated role', async () => {
    const response = await server.inject({
      method: 'GET',
      url: ROUTE
    })

    expect(response.statusCode).toBe(302)
    expect(response.headers.location).toBe('/auth/forbidden')
    expect(wreck.get).not.toHaveBeenCalled()
  })

  test('requires an approved BNG completer role', async () => {
    const response = await server.inject({
      method: 'GET',
      url: ROUTE,
      auth: {
        strategy: 'session',
        credentials: { ...AUTH.credentials, roles: [] }
      }
    })

    expect(response.statusCode).toBe(302)
    expect(response.headers.location).toBe('/auth/forbidden')
    expect(wreck.get).not.toHaveBeenCalled()
  })

  test('rejects an invalid project ID', async () => {
    const response = await server.inject({
      method: 'GET',
      url: '/projects/not-a-uuid/upload-file',
      auth: AUTH
    })

    expect(response.statusCode).toBe(400)
    expect(wreck.get).not.toHaveBeenCalled()
  })

  test('renders the complete selection page', async () => {
    const response = await server.inject({
      method: 'GET',
      url: `${ROUTE}?returnUrl=${encodeURIComponent(PROJECT_SUMMARY)}`,
      auth: AUTH
    })

    expect(response.statusCode).toBe(200)
    const document = parseHtml(response.result)
    const cancel = all(document, 'a.govuk-link').filter(
      (element) => element.textContent.trim() === 'Cancel'
    )

    expect(text(document, '.govuk-caption-m')).toContain('Habitat project')
    expect(text(document, 'h1')).toContain('What would you like to upload?')
    expect(text(document, 'main')).toContain(
      'You can either use a baseline file to check the details of your project, or a post-intervention file to review its BNG status.'
    )
    expect(text(document, 'main')).toContain(
      'Choose from the following options:'
    )
    expect(text(document, `label[for="uploadType"]`)).toContain(
      FILE_TYPES.baseline.text
    )
    expect(text(document, `label[for="uploadType-2"]`)).toContain(
      FILE_TYPES.postIntervention.text
    )
    expect(text(document, 'button[type="submit"]')).toContain('Continue')
    expect(
      document.querySelector('a.govuk-back-link').getAttribute('href')
    ).toBe('/manage-projects')
    expect(cancel[0].getAttribute('href')).toBe('/manage-projects')
    expect(
      document
        .querySelector('main input[name="returnUrl"]')
        .getAttribute('value')
    ).toBe(PROJECT_SUMMARY)
  })

  test('rejects a POST without a CSRF token', async () => {
    const response = await server.inject({
      method: 'POST',
      url: ROUTE,
      auth: AUTH,
      payload: {
        uploadType: FILE_TYPES.baseline.value,
        returnUrl: PROJECT_SUMMARY
      }
    })

    expect(response.statusCode).toBe(403)
    expect(wreck.get).not.toHaveBeenCalled()
  })

  test('redirects a baseline selection to the baseline chooser', async () => {
    const response = await server.inject({
      method: 'POST',
      url: ROUTE,
      auth: AUTH,
      headers: { cookie: crumb.cookie },
      payload: {
        crumb: crumb.token,
        uploadType: FILE_TYPES.baseline.value,
        returnUrl: PROJECT_SUMMARY
      }
    })

    expect(response.statusCode).toBe(302)
    expect(response.headers.location).toBe(
      `/projects/${PROJECT_ID}/upload-baseline-file?returnUrl=%2Fprojects%2F${PROJECT_ID}%2Fproject-summary`
    )
  })

  test('redirects a PI selection when the project has baseline data', async () => {
    mockProject({ baseline: { uploadId: 'baseline-upload' } })

    const response = await server.inject({
      method: 'POST',
      url: ROUTE,
      auth: AUTH,
      headers: { cookie: crumb.cookie },
      payload: {
        crumb: crumb.token,
        uploadType: FILE_TYPES.postIntervention.value,
        returnUrl: PROJECT_SUMMARY
      }
    })

    expect(response.statusCode).toBe(302)
    expect(response.headers.location).toBe(
      `/projects/${PROJECT_ID}/upload-post-intervention-file?returnUrl=%2Fprojects%2F${PROJECT_ID}%2Fproject-summary`
    )
  })

  test('redirects a PI selection when the project has no baseline yet', async () => {
    const response = await server.inject({
      method: 'POST',
      url: ROUTE,
      auth: AUTH,
      headers: { cookie: crumb.cookie },
      payload: {
        crumb: crumb.token,
        uploadType: FILE_TYPES.postIntervention.value,
        returnUrl: PROJECT_SUMMARY
      }
    })

    expect(response.statusCode).toBe(302)
    expect(response.headers.location).toBe(
      `/projects/${PROJECT_ID}/upload-post-intervention-file?returnUrl=%2Fprojects%2F${PROJECT_ID}%2Fproject-summary`
    )
  })

  test('renders both errors when no upload type is selected', async () => {
    const response = await server.inject({
      method: 'POST',
      url: ROUTE,
      auth: AUTH,
      headers: { cookie: crumb.cookie },
      payload: {
        crumb: crumb.token,
        returnUrl: PROJECT_SUMMARY
      }
    })

    expect(response.statusCode).toBe(200)
    expect(
      response.result.match(new RegExp(SELECT_FILE_TYPE_ERROR, 'g'))
    ).toHaveLength(2)
  })

  test('does not redirect Back or Cancel to an external URL', async () => {
    mockProject({ baseline: { uploadId: 'baseline-upload' } })

    const response = await server.inject({
      method: 'GET',
      url: `${ROUTE}?returnUrl=${encodeURIComponent('https://example.com')}`,
      auth: AUTH
    })

    expect(response.statusCode).toBe(200)
    const document = parseHtml(response.result)
    const cancel = all(document, 'a.govuk-link').filter(
      (element) => element.textContent.trim() === 'Cancel'
    )

    expect(response.result).not.toContain('https://example.com')
    expect(
      document.querySelector('a.govuk-back-link').getAttribute('href')
    ).toBe(PROJECT_SUMMARY)
    expect(cancel[0].getAttribute('href')).toBe(PROJECT_SUMMARY)
  })
})
