// Orange flags (BMD-822): advisory warnings the backend derives on import and
// saves against each habitat as codes (FLAG1 to FLAG10, and FLAG11 from
// BMD-1244). The words the user
// sees are the content team's (BMD-1137 AC2, column C of the master sheet),
// so they live here rather than in the backend.

import {
  RETENTION_CREATED,
  RETENTION_ENHANCED,
  featureRetentionCategory
} from '../../post-intervention-habitat-details/retention.js'
import { HABITAT_UPLOAD_TYPES } from './habitat-upload-types.js'

const STAGE_BASELINE = 'Baseline'
const UNIT_TYPE_AREA = 'Area'
const UNIT_TYPE_HEDGEROW = 'Hedgerow'
const UNIT_TYPE_WATERCOURSE = 'Watercourse'

/** The text shown for each flag code, in Flag ref order. */
const ORANGE_FLAG_TEXT = Object.freeze({
  FLAG1: 'Provide evidence that the habitat has reached target condition.',
  FLAG2:
    "Provide evidence that habitat creation has started and that 'poor' condition has been reached.",
  FLAG3: 'Provide evidence that habitat creation has started or is in place.',
  FLAG4: 'Provide evidence that habitat creation has started or is in place.',
  FLAG5:
    'Check that the habitat you are delaying starting is in the required condition.',
  FLAG6:
    "'Low' difficulty only applies if the new habitat is fully implemented before removing any others.",
  FLAG7:
    "Provide evidence to show that the 'fairly' category has been used correctly.",
  FLAG8: 'Ensure that the change in habitat type is BNG compliant.',
  FLAG9:
    'A time-to-target condition of more than 30 years may require a non-standard agreement.',
  FLAG10: 'Ensure watercourse details are provided.',
  // BMD-1244. Interim wording until the content team supplies the final text.
  FLAG11:
    'The enhanced length of this watercourse is longer than its baseline length. Check that the lengths are correct.'
})

const FLAG_ORDER = Object.keys(ORANGE_FLAG_TEXT)

// Each layer both documents hold, in the order the metric lists them. Trees
// and vertical habitats are area habitats, as the backend counts them.
const LAYERS = [
  { key: 'habitats', unitType: UNIT_TYPE_AREA },
  { key: 'verticalHabitats', unitType: UNIT_TYPE_AREA },
  { key: 'trees', unitType: UNIT_TYPE_AREA },
  { key: 'hedgerows', unitType: UNIT_TYPE_HEDGEROW },
  { key: 'watercourses', unitType: UNIT_TYPE_WATERCOURSE }
]

// Retained habitats never have orange flags (BMD-822), so only these stages
// of a post-intervention habitat are listed or counted (BMD-1202).
const FLAGGED_POST_INTERVENTION_STAGES = new Set([
  RETENTION_CREATED,
  RETENTION_ENHANCED
])

/**
 * A feature's known flag codes in Flag ref order (BMD-1137 AC3). A code this
 * frontend has no text for is dropped rather than shown as a bare code.
 *
 * @param {{ orangeFlags?: unknown }} feature
 * @returns {string[]}
 */
function featureOrangeFlags(feature) {
  const flags = Array.isArray(feature?.orangeFlags) ? feature.orangeFlags : []
  return FLAG_ORDER.filter((code) => flags.includes(code))
}

function phaseEntries(document, { stageOf, detailsRoute }) {
  return LAYERS.flatMap(({ key, unitType }) => {
    const features = Array.isArray(document?.[key]) ? document[key] : []
    return features.flatMap((feature) => {
      const stage = stageOf(feature)
      return stage ? [{ feature, stage, unitType, detailsRoute }] : []
    })
  })
}

// Known limit: on a project imported before the retention category moved to
// the feature root, an area habitat whose nested category is "Lost" is read
// as Retained, as every other post-intervention page reads it (through
// featureRetentionCategory), so its flags are not listed or counted. The
// backend treats it as Created; a fresh upload stores it at the root.
function postInterventionStage(feature) {
  const category = featureRetentionCategory(feature)
  return FLAGGED_POST_INTERVENTION_STAGES.has(category) ? category : null
}

// Every habitat that can carry orange flags: all baseline habitats, and
// Created or Enhanced post-intervention ones.
function flaggableHabitats(project) {
  return [
    ...phaseEntries(project?.baseline, {
      stageOf: () => STAGE_BASELINE,
      detailsRoute: HABITAT_UPLOAD_TYPES.baseline.detailsRoute
    }),
    ...phaseEntries(project?.postIntervention, {
      stageOf: postInterventionStage,
      detailsRoute: HABITAT_UPLOAD_TYPES.postIntervention.detailsRoute
    })
  ]
}

/**
 * The text of each of a feature's known orange flags, in Flag ref order.
 *
 * @param {{ orangeFlags?: unknown }} feature
 * @returns {string[]}
 */
function orangeFlagTexts(feature) {
  return featureOrangeFlags(feature).map((code) => ORANGE_FLAG_TEXT[code])
}

/**
 * The text of a post-intervention habitat's orange flags, for its details
 * page. Only a Created or Enhanced habitat shows them, as only those are
 * listed and counted: a Retained one shows none, even where flags are saved
 * against it or the baseline habitat it keeps.
 *
 * @param {{ orangeFlags?: unknown }} feature
 * @returns {string[]}
 */
function postInterventionFlagTexts(feature) {
  return postInterventionStage(feature) ? orangeFlagTexts(feature) : []
}

/**
 * Every baseline and post-intervention habitat with at least one orange
 * flag, with what the Flags page shows about it. Unsorted.
 *
 * @param {object} project the project document
 * @returns {{ feature: object, stage: string, unitType: string, flags: string[], detailsRoute: string }[]}
 */
function collectFlaggedHabitats(project) {
  return flaggableHabitats(project).flatMap((entry) => {
    const flags = featureOrangeFlags(entry.feature)
    return flags.length > 0 ? [{ ...entry, flags }] : []
  })
}

/**
 * Whether any habitat that can carry flags has not had them worked out. The
 * backend leaves `orangeFlags` off a project saved before BMD-822 until the
 * file is uploaded again: absent means not worked out, not that none apply.
 *
 * @param {object} project the project document
 * @returns {boolean}
 */
function hasHabitatsWithoutOrangeFlags(project) {
  return flaggableHabitats(project).some(
    ({ feature }) => !Array.isArray(feature?.orangeFlags)
  )
}

/**
 * The number of orange flags across the project: a habitat with two flags
 * counts twice (BMD-1202 "Counts & Link").
 *
 * @param {object} project the project document
 * @returns {number}
 */
function countOrangeFlags(project) {
  return collectFlaggedHabitats(project).reduce(
    (total, { flags }) => total + flags.length,
    0
  )
}

export {
  ORANGE_FLAG_TEXT,
  collectFlaggedHabitats,
  countOrangeFlags,
  featureOrangeFlags,
  hasHabitatsWithoutOrangeFlags,
  orangeFlagTexts,
  postInterventionFlagTexts
}
