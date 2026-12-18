import {
  watercourseCreationReference,
  watercourseEnhancementReference
} from './created-watercourse-test-fixtures.js'
import { vi } from 'vitest'

import { wreck } from '../common/helpers/wreck-client.js'
import {
  hedgerowCreationReference,
  hedgerowEnhancementReference
} from './created-hedgerow-test-fixtures.js'
import {
  creationReference,
  enhancementReference
} from './created-area-test-fixtures.js'

export const projectId = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d'
export const featureId = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
export const baselineFeatureId = 'cccccccc-cccc-cccc-cccc-cccccccccccc'
export const TEST_PROJECT_NAME = 'Test Project'

/**
 * The "View baseline details" link on the details page of the feature
 * `featureId`: the baseline habitat's details, naming this page in returnUrl
 * so that their Back and Cancel come back here.
 *
 * @param {string} [baselineId]
 * @param {string} [pageReturnUrl] the returnUrl this page was opened with
 * @returns {string}
 */
export function viewBaselineHref(
  baselineId = baselineFeatureId,
  pageReturnUrl = ''
) {
  const thisPage = new URLSearchParams({ featureId, projectId })
  if (pageReturnUrl) {
    thisPage.set('returnUrl', pageReturnUrl)
  }
  const baselinePage = new URLSearchParams({
    featureId: baselineId,
    projectId,
    returnUrl: `/post-intervention-habitat-details?${thisPage.toString()}`
  })
  return `/baseline-habitat-details?${baselinePage.toString()}`
}

export const createMockH = () => ({
  view: vi.fn().mockReturnThis(),
  redirect: vi.fn().mockReturnThis()
})

export const projectPayload = {
  payload: { project: { name: TEST_PROJECT_NAME } }
}
export const projectWithBaselinePayload = {
  payload: {
    project: {
      name: TEST_PROJECT_NAME,
      baseline: { habitats: [{ featureId: baselineFeatureId, ref: 'P-1' }] }
    }
  }
}

/**
 * Whether a backend URL asks for a reference. A creation reference's path ends
 * the URL; an enhancement reference's is followed by its baseline as a query,
 * so its path is given with a trailing "?" and matched anywhere in the URL.
 *
 * @param {string} url
 * @param {string} referencePath e.g. '/reference/area-creation' or
 *   '/reference/area-enhancement?'
 * @returns {boolean}
 */
export function servesReference(url, referencePath) {
  return referencePath.endsWith('?')
    ? url.includes(referencePath)
    : url.endsWith(referencePath)
}

/**
 * @param {string} url
 * @returns {boolean}
 */
export function isProjectUrl(url) {
  return (
    url.includes(`/projects/${projectId}`) &&
    !url.includes('/post-intervention/features/')
  )
}

/**
 * Mock the PI feature endpoint and the project endpoint.
 *
 * @param {object} featurePayload
 * @param {object} [projectResponse]
 */
export function mockFeature(featurePayload, projectResponse = projectPayload) {
  vi.mocked(wreck.get).mockImplementation((url) => {
    if (url.endsWith('/reference/watercourse-creation')) {
      return Promise.resolve({ payload: watercourseCreationReference })
    }
    if (url.endsWith('/reference/hedgerow-creation')) {
      return Promise.resolve({ payload: hedgerowCreationReference })
    }
    if (url.includes('/reference/watercourse-enhancement?')) {
      return Promise.resolve({ payload: watercourseEnhancementReference })
    }
    if (url.includes('/reference/hedgerow-enhancement?')) {
      return Promise.resolve({ payload: hedgerowEnhancementReference })
    }
    if (url.endsWith('/reference/area-creation')) {
      return Promise.resolve({ payload: creationReference })
    }
    if (url.includes('/reference/area-enhancement?')) {
      return Promise.resolve({ payload: enhancementReference })
    }
    if (url.includes(`/post-intervention/features/${featureId}`)) {
      return Promise.resolve({ payload: featurePayload })
    }
    if (isProjectUrl(url)) {
      return Promise.resolve(projectResponse)
    }
    throw new Error(`Unexpected URL ${url}`)
  })
}

/**
 * Mock a Created/Enhanced area habitat with a matching baseline parcel by ref.
 *
 * @param {{
 *   ref: string,
 *   retentionCategory: string,
 *   proposed: object,
 *   baseline?: object,
 *   projectName?: string,
 *   sizeSquareMetres?: number,
 *   units?: number,
 *   parentFeatureId?: string
 * }} options
 */
export function mockSectionAreaFeature({
  ref,
  retentionCategory,
  proposed,
  baseline = {},
  projectName = TEST_PROJECT_NAME,
  sizeSquareMetres = 0,
  units = 0,
  parentFeatureId = baselineFeatureId
}) {
  mockFeature(
    {
      type: 'habitat',
      feature: {
        featureId,
        ref,
        sizeSquareMetres,
        units,
        retentionCategory,
        parentFeatureId,
        baseline,
        proposed
      }
    },
    {
      payload: {
        project: {
          name: projectName,
          baseline: {
            habitats: [{ featureId: baselineFeatureId, ref }]
          }
        }
      }
    }
  )
}

/**
 * Mock a Created/Enhanced watercourse with a matching baseline parcel by ref.
 *
 * @param {{
 *   ref: string,
 *   retentionCategory: string,
 *   proposed: object,
 *   baseline?: object,
 *   projectName?: string,
 *   sizeMetres?: number,
 *   units?: number,
 *   parentFeatureId?: string
 * }} options
 */
export function mockSectionWatercourseFeature({
  ref,
  retentionCategory,
  proposed,
  baseline = {},
  projectName = TEST_PROJECT_NAME,
  sizeMetres = 0,
  units = 0
}) {
  mockFeature(
    {
      type: 'watercourse',
      feature: {
        featureId,
        ref,
        sizeMetres,
        units,
        retentionCategory,
        baseline,
        proposed
      }
    },
    {
      payload: {
        project: {
          name: projectName,
          baseline: {
            watercourses: [{ featureId: baselineFeatureId, ref }]
          }
        }
      }
    }
  )
}
