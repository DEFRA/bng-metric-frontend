import {
  formatAreaHectares,
  formatLengthKmDisplay
} from './format-habitat-values.js'
import { NO_OUTCOME_TEXT, formatOutcomeShare } from './baseline-habitat-grid.js'
import { displayedOutcome } from './baseline-outcome-display.js'
import { STATUS_INCOMPLETE } from './habitat-status.js'
import { hasPostInterventionData } from './project-state.js'
import {
  RETENTION_ENHANCED,
  featureRetentionCategory
} from '../../post-intervention-habitat-details/retention.js'
import { pageTextOf } from '../page-content/page-content.js'

const baselineHabitatDetailsText = pageTextOf('baseline-habitat-details')

const AREA_MEASURE = Object.freeze({
  heading: baselineHabitatDetailsText('unitsHectares'),
  readSize: (share) => share.sizeSquareMetres,
  formatSize: formatAreaHectares
})

const LENGTH_MEASURE = Object.freeze({
  heading: baselineHabitatDetailsText('unitsKilometres'),
  readSize: (share) => share.sizeMetres,
  formatSize: formatLengthKmDisplay
})

// Each baseline feature type, as the backend's feature endpoint reports it,
// with the layer its post-intervention children and outcome are saved under
// and how its size is measured. Trees and vertical area habitats are area
// habitats, sized in hectares as an area habitat is.
const FEATURE_TYPES = Object.freeze({
  habitat: { layer: 'habitats', ...AREA_MEASURE },
  tree: { layer: 'trees', ...AREA_MEASURE },
  verticalHabitat: { layer: 'verticalHabitats', ...AREA_MEASURE },
  hedgerow: { layer: 'hedgerows', ...LENGTH_MEASURE },
  watercourse: { layer: 'watercourses', ...LENGTH_MEASURE }
})

const HALF_WIDTH = 'govuk-!-width-one-half'

// In the order the rows are shown, each named by its key in the outcome.
const OUTCOME_ROWS = Object.freeze([
  { text: baselineHabitatDetailsText('retained'), key: 'retained' },
  { text: baselineHabitatDetailsText('enhanced'), key: 'enhanced' },
  { text: baselineHabitatDetailsText('lost'), key: 'lost' }
])

// The rows whose units depend on the enhanced habitats' units (AC5).
const DEPENDS_ON_ENHANCED_UNITS = new Set(['enhanced', 'lost'])

/**
 * Whether an Enhanced post-intervention habitat linked to the baseline
 * habitat has a size and cannot have its units calculated (AC5). It is read
 * from the project as it is now, so it clears once the user completes the
 * enhanced habitat.
 */
function hasIncompleteEnhancement(project, layer, featureId, readSize) {
  return (project.postIntervention[layer] ?? []).some(
    (child) =>
      child.parentFeatureId === featureId &&
      featureRetentionCategory(child) === RETENTION_ENHANCED &&
      child.status === STATUS_INCOMPLETE &&
      readSize(child) > 0
  )
}

/**
 * A row's value: "{units} ({size})" (AC1–AC3, AC6, AC7), "No data ({size})"
 * where its units cannot be calculated (AC5) or are not saved, or a single
 * "No data" where there is no figure at all (AC4). Unlike the grid cell, it
 * keeps the size beside "No data", as AC5 asks. A share of no size has no
 * units whatever the enhanced habitat's condition, so its saved zero is shown
 * even where the enhancement is incomplete: a habitat enhanced whole loses
 * nothing.
 */
function outcomeValue(share, measure, unitsUnknown) {
  const { units, size } = formatOutcomeShare(share, measure)
  if (!size) {
    return NO_OUTCOME_TEXT
  }
  const masked = unitsUnknown && measure.readSize(share) > 0
  return `${(!masked && units) || NO_OUTCOME_TEXT} (${size})`
}

/**
 * The retained, enhanced and lost table on a baseline habitat's details page
 * (BMD-1205): what the post-intervention habitats keep, enhance and lose of
 * it, in units and in size, as the import saved it in
 * `postIntervention.baselineOutcomes` (BMD-1083, BMD-1206) and the Metric
 * download shows it (displayedOutcome). A project with no
 * post-intervention habitats has no figures, so each row shows "No data".
 * Built from what is saved, never from unsaved choices on the page (AC8).
 *
 * @param {object | null | undefined} project
 * @param {string} featureType the feature's type, as the backend reports it
 * @param {string} featureId
 * @returns {{ head: object[], rows: object[][] } | null} null for a feature
 *   type with no such table
 */
function buildOutcomeTable(project, featureType, featureId) {
  const measure = FEATURE_TYPES[featureType]
  if (!measure) {
    return null
  }
  const withPostIntervention = hasPostInterventionData(project)
  const outcome = withPostIntervention
    ? displayedOutcome(
        project,
        project.postIntervention.baselineOutcomes?.find(
          (entry) =>
            entry.layer === measure.layer && entry.featureId === featureId
        )
      )
    : undefined
  const enhancementIncomplete =
    Boolean(outcome) &&
    hasIncompleteEnhancement(
      project,
      measure.layer,
      featureId,
      measure.readSize
    )

  // As designed: two equal columns, the figures left-aligned under their
  // heading, each row headed by its bold label.
  return {
    head: [
      {
        text: baselineHabitatDetailsText('interventionColumn'),
        classes: HALF_WIDTH
      },
      { text: measure.heading, classes: HALF_WIDTH }
    ],
    rows: OUTCOME_ROWS.map(({ text, key }) => [
      { text },
      {
        text: outcomeValue(
          outcome?.[key],
          measure,
          enhancementIncomplete && DEPENDS_ON_ENHANCED_UNITS.has(key)
        )
      }
    ])
  }
}

export { buildOutcomeTable }
