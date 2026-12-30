import Boom from '@hapi/boom'
import { wreck } from '../common/helpers/wreck-client.js'
import {
  baselineFeatureId,
  createMockH,
  featureId,
  isProjectUrl,
  projectId,
  viewBaselineHref
} from './controller-test-helpers.js'

vi.mock('../common/helpers/wreck-client.js', () => ({
  wreck: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    put: vi.fn(),
    delete: vi.fn()
  }
}))

const { getController } = await import('./controller.js')

describe('#postInterventionHabitatDetailsController enhanced hedgerow', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  // Since BMD-1046 an Enhanced hedgerow is edited on the Created hedgerow form.
  // BMD-733's read-only page is the fallback while the backend does not serve
  // the hedgerow enhancement reference, as here.
  test('GET renders the Enhanced hedgerow details page with section layout', async () => {
    vi.mocked(wreck.get).mockImplementation((url) => {
      if (url.includes('/reference/hedgerow-enhancement')) {
        return Promise.reject(Boom.notFound())
      }
      if (url.includes(`/post-intervention/features/${featureId}`)) {
        return Promise.resolve({
          payload: {
            type: 'hedgerow',
            feature: {
              featureId,
              ref: 'Hedge P-H2',
              sizeMetres: 336,
              units: 4.25,
              retentionCategory: 'Enhanced',
              parentFeatureId: baselineFeatureId,
              baseline: { condition: 'Poor' },
              proposed: {
                type: 'Native hedgerow',
                condition: 'Moderate',
                conditionScore: 2,
                distinctiveness: 'Low',
                distinctivenessScore: 2,
                standardTimeToTargetCondition: '10',
                difficulty: 'Low',
                standardDifficulty: 'Low',
                advanceOrDelay: 'Delay',
                finalTimeToTargetCondition: '15',
                difficultyMultiplier: 1
              }
            }
          }
        })
      }
      if (isProjectUrl(url)) {
        return Promise.resolve({
          payload: {
            project: {
              name: 'Test Project',
              baseline: {
                hedgerows: [{ featureId: baselineFeatureId, ref: 'Hedge P-H2' }]
              }
            }
          }
        })
      }
      throw new Error(`Unexpected URL ${url}`)
    })

    const h = createMockH()
    await getController.handler({ query: { projectId, featureId } }, h)

    expect(h.view).toHaveBeenCalledWith(
      'habitat-details/pi-hedgerow-details-enhanced',
      expect.objectContaining({
        heading: 'Hedge P-H2',
        caption: 'Test Project',
        habitatDetailsSectionHeading: 'Post-intervention habitat details',
        timeDifficultySectionHeading: 'Time to target / difficulty',
        habitatUnitsLabel: 'Habitat units delivered',
        interventionDisplay: 'Enhanced',
        sizeDisplay: '0.336km',
        habitatTypeDisplay: 'Native hedgerow',
        targetConditionDisplay: 'Moderate (2)',
        standardTimeToTargetDisplay: 'Poor to Moderate - 10 years',
        standardDifficultyDisplay: 'Low',
        advanceOrDelayDisplay: 'Delay',
        finalTimeToTargetDisplay: '15',
        appliedDifficultyMultiplierDisplay: 'Low (×1)',
        viewBaselineHref: viewBaselineHref(baselineFeatureId),
        backHref: `/projects/${projectId}/hedgerows-post-intervention`
      })
    )
    expect(h.view.mock.calls[0][1]).not.toHaveProperty('formAction')
  })
})
