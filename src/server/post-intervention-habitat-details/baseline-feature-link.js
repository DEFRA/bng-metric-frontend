// The baseline feature a post-intervention details page links to with "View
// baseline details": the parent the feature names.

import { featureRetentionCategory, RETENTION_CREATED } from './retention.js'

const BASELINE_LAYERS = [
  'habitats',
  'verticalHabitats',
  'trees',
  'hedgerows',
  'watercourses'
]

/**
 * The baseline feature a post-intervention feature names as its parent: the
 * one it continues or enhances. The backend links it by the parent_uuid in the
 * file, so refs play no part: a feature with no parentFeatureId has no
 * baseline link, and neither does one whose parent the baseline no longer
 * holds.
 */
function parentBaselineFeatureId(project, feature) {
  const parentId = feature.parentFeatureId
  if (!parentId) {
    return null
  }
  const baseline = project?.project?.baseline
  const exists = BASELINE_LAYERS.some((layer) =>
    baseline?.[layer]?.some((f) => f.featureId === parentId)
  )
  return exists ? parentId : null
}

/**
 * A Created feature's page links to no baseline feature, whatever its type:
 * it is recorded as a creation of its own. That holds for one Created over a
 * baseline feature it degrades, though it names that feature as its parent.
 */
const isUnlinked = (feature) =>
  featureRetentionCategory(feature) === RETENTION_CREATED

/**
 * The baseline feature a Retained or Enhanced post-intervention feature's
 * "View baseline details" opens; null for a Created one.
 *
 * @param {object} project
 * @param {object} feature the post-intervention feature, as fetched
 * @returns {string|null}
 */
export function baselineFeatureIdFor(project, feature) {
  if (isUnlinked(feature)) {
    return null
  }
  return parentBaselineFeatureId(project, feature)
}
