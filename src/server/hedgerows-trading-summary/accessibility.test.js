// @vitest-environment happy-dom
import { createServer } from '../server.js'
import { wreck } from '../common/helpers/wreck-client.js'
import { loadPage } from '../test-helpers/load-page.js'
import { runAxeChecks } from '../test-helpers/axe-helper.js'
import { assertLayoutLandmarks } from '../test-helpers/assert-landmarks.js'
import { WORKED_EXAMPLE_TRADING_RULES } from './worked-example.fixture.js'
import { TYPED_HEDGEROW } from '../common/test-helpers/trading-rules.js'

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

describe('Hedgerows trading summary page accessibility checks', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  test('has no accessibility violations with the worked example figures', async () => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: 200 },
      payload: {
        tradingRuleStatuses: {
          hedgerows: {
            medium: 'Met',
            low: 'Not met',
            veryLow: 'Not met',
            overall: 'Not met'
          }
        },
        project: {
          name: 'Worked example',
          baseline: {
            hedgerows: [{ ...TYPED_HEDGEROW, id: 'baseline-hedge' }]
          },
          postIntervention: {
            hedgerows: [{ id: 'created-hedge' }],
            tradingRules: { hedgerows: WORKED_EXAMPLE_TRADING_RULES }
          }
        }
      }
    })

    const { document } = await loadPage({
      requestUrl: `/projects/${PROJECT_ID}/hedgerows-trading-summary`,
      server,
      auth
    })

    assertLayoutLandmarks(document)
    await runAxeChecks(document.documentElement)
  })

  // A post-intervention-only hedgerow gives the trading summary nothing to
  // group, so that page redirects (BMD-1247) and has no markup to check.
  test('has no accessibility violations without saved figures', async () => {
    vi.mocked(wreck.get).mockResolvedValue({
      res: { statusCode: 200 },
      payload: {
        project: {
          name: 'Test project',
          baseline: { hedgerows: [TYPED_HEDGEROW] },
          postIntervention: {}
        }
      }
    })

    const { document } = await loadPage({
      requestUrl: `/projects/${PROJECT_ID}/hedgerows-trading-summary`,
      server,
      auth
    })

    assertLayoutLandmarks(document)
    await runAxeChecks(document.documentElement)
  })
})
