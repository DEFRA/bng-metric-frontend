// @vitest-environment happy-dom
import { createServer } from '../server.js'
import { wreck } from '../common/helpers/wreck-client.js'
import { loadPage } from '../test-helpers/load-page.js'
import { runAxeChecks } from '../test-helpers/axe-helper.js'
import { assertLayoutLandmarks } from '../test-helpers/assert-landmarks.js'

vi.mock('../common/helpers/wreck-client.js', () => ({
  wreck: { get: vi.fn() }
}))

const PROJECT_ID = '11111111-1111-4111-8111-111111111111'
const auth = {
  strategy: 'session',
  credentials: {
    sub: 'test-user',
    email: 'test@example.com',
    roles: ['aaa-bbb:bng completer:3']
  }
}

function project(orangeFlags) {
  return {
    project: {
      name: 'Riverbank restoration',
      baseline: {
        habitats: [
          {
            featureId: '22222222-2222-4222-8222-222222222222',
            ref: 'B-A1',
            type: 'Modified grassland',
            comment: 'Surveyed in May.',
            orangeFlags
          }
        ],
        hedgerows: [{ ref: 'B-H1', type: 'Native hedgerow', orangeFlags: [] }]
      }
    }
  }
}

describe('Flags page accessibility checks', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  afterEach(() => {
    vi.mocked(wreck.get).mockReset()
  })

  test.each([
    ['the flags table', ['FLAG7', 'FLAG1']],
    ['no orange flags', []]
  ])('has no accessibility violations with %s', async (_, orangeFlags) => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: 200 },
      payload: project(orangeFlags)
    })

    const { document } = await loadPage({
      requestUrl: `/projects/${PROJECT_ID}/flags`,
      server,
      auth
    })

    assertLayoutLandmarks(document)
    await runAxeChecks(document.documentElement)
  })
})
