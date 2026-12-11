import {
  RETENTION_ENHANCED,
  RETENTION_RETAINED,
  featureRetentionCategory
} from '../../post-intervention-habitat-details/retention.js'

const WATERCOURSES_LAYER = 'watercourses'

const lengthOf = (features) =>
  features.reduce((sum, feature) => sum + (feature.sizeMetres ?? 0), 0)

/**
 * A share of a baseline watercourse by a length: the length, and the
 * watercourse's baseline units in proportion to it, as the Metric prices
 * the baseline row's retained and enhanced lengths. A share the backend
 * saved with no units keeps none, so it still shows "No data".
 *
 * @param {object} parent the baseline watercourse
 * @param {number} sizeMetres the length drawn
 * @param {object | undefined} saved the share as the backend saved it
 */
function lengthShare(parent, sizeMetres, saved) {
  const units =
    Number.isFinite(saved?.units) &&
    Number.isFinite(parent.units) &&
    parent.sizeMetres > 0
      ? parent.units * (sizeMetres / parent.sizeMetres)
      : null
  return { sizeMetres, units }
}

/**
 * What the post-intervention habitats retain, enhance and lose of a
 * baseline habitat, as the Metric download shows it (BMD-1206).
 *
 * The backend saves each share of a watercourse kept whole in proportion to
 * the watercourse, so one enhanced by a re-meandered, longer channel shows
 * as enhanced by no more than its own length. The Metric, and the download,
 * enhance it by the length drawn, priced at the baseline rate: default-site's
 * R006, 128.6m long and enhanced by 143.9m, is enhanced by 0.1439km and 0.86
 * units, not 0.1286km and 0.77. So a watercourse with Enhanced parts shows
 * them by the length drawn, and its Retained parts too, as the download
 * places a watercourse kept in parts. Its lost share is the backend's. Every
 * other habitat shows the backend's shares as they are.
 *
 * Where its Retained parts are drawn as long as it, or longer, they leave
 * its Enhanced parts none of it to enhance: the download writes it retained
 * whole, by its own length, and enhanced by nothing, and so does this.
 *
 * Only how the shares are shown changes: the units the service calculates
 * are the backend's.
 *
 * @param {object | null | undefined} project
 * @param {object | undefined} outcome a `postIntervention.baselineOutcomes`
 *   entry
 * @returns {object | undefined} the outcome to show
 */
function displayedOutcome(project, outcome) {
  if (outcome?.layer !== WATERCOURSES_LAYER) {
    return outcome
  }
  const parent = (project?.baseline?.watercourses ?? []).find(
    (feature) => feature.featureId === outcome.featureId
  )
  const children = (project?.postIntervention?.watercourses ?? []).filter(
    (child) => child.parentFeatureId === outcome.featureId
  )
  const ofCategory = (category) =>
    children.filter((child) => featureRetentionCategory(child) === category)
  const enhancedLength = lengthOf(ofCategory(RETENTION_ENHANCED))
  if (!parent || enhancedLength <= 0) {
    return outcome
  }
  const retained = ofCategory(RETENTION_RETAINED)
  if (retained.length === 0) {
    return {
      ...outcome,
      enhanced: lengthShare(parent, enhancedLength, outcome.enhanced)
    }
  }
  const retainedLength = lengthOf(retained)
  if (parent.sizeMetres > 0 && retainedLength >= parent.sizeMetres) {
    return {
      ...outcome,
      retained: lengthShare(parent, parent.sizeMetres, outcome.retained),
      enhanced: lengthShare(parent, 0, outcome.enhanced)
    }
  }
  return {
    ...outcome,
    retained: lengthShare(parent, retainedLength, outcome.retained),
    enhanced: lengthShare(parent, enhancedLength, outcome.enhanced)
  }
}

export { displayedOutcome }
