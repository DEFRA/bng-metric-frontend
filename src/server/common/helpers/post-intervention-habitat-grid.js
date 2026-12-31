import { MAX_YEARS } from '../../../shared/created-area-details.js'
import {
  finalTimeToTargetText,
  formatWordedFinalTimeToTarget
} from '../../../shared/time-multiplier-display.js'
import {
  RETENTION_CREATED,
  RETENTION_ENHANCED,
  RETENTION_RETAINED
} from '../../post-intervention-habitat-details/retention.js'
import {
  OVER_MAX_YEARS,
  OVER_MAX_YEARS_DISPLAY
} from '../../post-intervention-habitat-details/constants.js'
import {
  LOW_STRATEGIC_SIGNIFICANCE,
  proposedStrategicSignificanceDisplay
} from '../../post-intervention-habitat-details/view-only-shared.js'
import { formatHabitatUnits } from './format-habitat-values.js'
import { HABITAT_UPLOAD_TYPES } from './habitat-upload-types.js'
import {
  EMPTY_DISPLAY,
  STATUS_COLUMN,
  TOTALS_LABEL,
  boldCell,
  buildHabitatGrid,
  buildListRefCell,
  formatLabelAndScore,
  numericCell,
  textCell
} from './habitat-grid.js'
import { isFiniteNumber } from './unit-summary.js'

const HABITATS_WORD = 'habitats'
const YEAR_SINGULAR = 1
const YEAR_LABEL_SINGULAR = 'year'
const YEAR_LABEL_PLURAL = 'years'
const INTERVENTION_WITH_CONDITION = RETENTION_RETAINED
const INTERVENTION_WITH_TARGET_FIELDS = new Set([
  RETENTION_ENHANCED,
  RETENTION_CREATED
])

function proposedOf(feature) {
  return feature?.proposed ?? {}
}

function sourceValue(feature, source, key) {
  const nested = source?.[key]
  if (nested != null && nested !== EMPTY_DISPLAY) {
    return nested
  }
  return feature?.[key]
}

function proposedValue(feature, key) {
  return sourceValue(feature, proposedOf(feature), key)
}

function descriptiveSource(feature, interventionType) {
  return interventionType === RETENTION_RETAINED && feature?.baseline
    ? feature.baseline
    : proposedOf(feature)
}

function bandLabel(value) {
  if (value && typeof value === 'object' && typeof value.level === 'string') {
    return value.level
  }
  if (typeof value === 'string') {
    return value
  }
  return value
}

function yearsPhrase(years) {
  const unit = years === YEAR_SINGULAR ? YEAR_LABEL_SINGULAR : YEAR_LABEL_PLURAL
  return `${years} ${unit}`
}

function parseYears(value) {
  if (isFiniteNumber(value)) {
    return value
  }
  if (typeof value === 'string' && value.trim() !== EMPTY_DISPLAY) {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) {
      return parsed
    }
  }
  return null
}

function formatYears(value) {
  if (value === OVER_MAX_YEARS || value === OVER_MAX_YEARS_DISPLAY) {
    return yearsPhrase(OVER_MAX_YEARS_DISPLAY)
  }
  const years = parseYears(value)
  if (years === null) {
    return EMPTY_DISPLAY
  }
  return yearsPhrase(years)
}

function formatFinalTimeToTarget(proposed) {
  const existing = proposed.finalTimeToTargetCondition
  if (typeof existing === 'string' && existing.trim() !== EMPTY_DISPLAY) {
    return formatWordedFinalTimeToTarget(existing)
  }

  const years = formatYears(existing)
  if (!years) {
    return EMPTY_DISPLAY
  }

  return finalTimeToTargetText(years, proposed.timeMultiplier)
}

function sharedSizeColumns({
  readSize,
  formatSize,
  formatSizeTotal,
  returnUrl
}) {
  return [
    {
      text: 'Ref',
      cell: (feature, projectId) =>
        buildListRefCell(
          feature,
          projectId,
          HABITAT_UPLOAD_TYPES.postIntervention.detailsRoute,
          returnUrl
        ),
      total: () => boldCell(textCell(TOTALS_LABEL))
    },
    STATUS_COLUMN,
    {
      text: 'Units',
      numeric: true,
      cell: (feature) =>
        numericCell(formatHabitatUnits(feature.units), feature.units),
      total: (totals) => boldCell(numericCell(formatHabitatUnits(totals.units)))
    },
    {
      text: 'Size',
      numeric: true,
      // The feature too, for a page whose rows differ in unit: a vertical
      // area habitat's size is in square metres as well as in hectares.
      cell: (feature) =>
        numericCell(formatSize(readSize(feature), feature), readSize(feature)),
      total: (totals) => boldCell(numericCell(formatSizeTotal(totals.size)))
    }
  ]
}

function habitatTypeAndDistinctivenessColumns(interventionType) {
  return [
    {
      text: 'Habitat type',
      cell: (feature) => {
        const source = descriptiveSource(feature, interventionType)
        return textCell(sourceValue(feature, source, 'type'))
      }
    },
    {
      text: 'Distinctiveness',
      cell: (feature) => {
        const source = descriptiveSource(feature, interventionType)
        return textCell(
          formatLabelAndScore(
            bandLabel(sourceValue(feature, source, 'distinctiveness')),
            sourceValue(feature, source, 'distinctivenessScore')
          )
        )
      }
    }
  ]
}

function conditionColumn(interventionType) {
  return {
    text: 'Condition',
    cell: (feature) => {
      const source = descriptiveSource(feature, interventionType)
      return textCell(
        formatLabelAndScore(
          bandLabel(sourceValue(feature, source, 'condition')),
          sourceValue(feature, source, 'conditionScore')
        )
      )
    }
  }
}

// Retained features carry their baseline strategic significance, always Low (1);
// created and enhanced features show the proposed value they were priced at.
function strategicSignificanceColumn(interventionType) {
  return {
    text: 'Strategic significance',
    cell: (feature) =>
      textCell(
        interventionType === RETENTION_RETAINED
          ? LOW_STRATEGIC_SIGNIFICANCE
          : proposedStrategicSignificanceDisplay(proposedOf(feature))
      )
  }
}

function proposedYears(feature, field) {
  const value = proposedValue(feature, field)
  return proposedOf(feature)[`${field}Is30Plus`] === true && value === MAX_YEARS
    ? OVER_MAX_YEARS_DISPLAY
    : value
}

function targetAndTimeColumns() {
  return [
    {
      text: 'Target condition',
      cell: (feature) =>
        textCell(
          formatLabelAndScore(
            bandLabel(proposedValue(feature, 'condition')),
            proposedValue(feature, 'conditionScore')
          )
        )
    },
    {
      text: 'Standard time to target',
      cell: (feature) =>
        textCell(
          formatYears(proposedValue(feature, 'standardTimeToTargetCondition'))
        )
    },
    {
      text: 'Advance',
      cell: (feature) =>
        textCell(formatYears(proposedYears(feature, 'advanceYears')))
    },
    {
      text: 'Delay',
      cell: (feature) =>
        textCell(formatYears(proposedYears(feature, 'delayYears')))
    },
    {
      text: 'Final time to target',
      cell: (feature) => textCell(formatFinalTimeToTarget(proposedOf(feature)))
    },
    // The two difficulties, as the details page shows them (BMD-1273). The
    // standard band is the one the reference data holds for the habitat and
    // intervention, which no advance changes; the backend fills it in on read
    // for a feature priced before it was stored. It has no multiplier of its
    // own to show: the units are priced on the applied band, which an advance
    // can lower, so that is the column that carries the multiplier.
    {
      text: 'Standard difficulty',
      cell: (feature) =>
        textCell(
          formatLabelAndScore(
            bandLabel(proposedValue(feature, 'standardDifficulty'))
          )
        )
    },
    {
      text: 'Applied difficulty',
      cell: (feature) =>
        textCell(
          formatLabelAndScore(
            bandLabel(proposedValue(feature, 'difficulty')),
            proposedValue(feature, 'difficultyMultiplier')
          )
        )
    }
  ]
}

function buildColumns({
  interventionType,
  readSize,
  formatSize,
  formatSizeTotal,
  leadingExtraColumns = [],
  extraColumns = [],
  returnUrl
}) {
  return [
    ...sharedSizeColumns({ readSize, formatSize, formatSizeTotal, returnUrl }),
    ...leadingExtraColumns,
    ...habitatTypeAndDistinctivenessColumns(interventionType),
    ...(interventionType === INTERVENTION_WITH_CONDITION
      ? [conditionColumn(interventionType)]
      : []),
    ...extraColumns,
    strategicSignificanceColumn(interventionType),
    ...(INTERVENTION_WITH_TARGET_FIELDS.has(interventionType)
      ? targetAndTimeColumns()
      : [])
  ]
}

/**
 * Tab panel heading for a visible intervention type, e.g. "Created hedgerow habitats".
 *
 * @param {string} tabLabel
 * @param {string} habitatNoun
 * @returns {string}
 */
function habitatTabHeading(tabLabel, habitatNoun) {
  return `${tabLabel} ${habitatNoun} ${HABITATS_WORD}`
}

/**
 * Build the habitat-details grid for one post-intervention tab.
 *
 * @param {object} options
 * @param {object[]} options.features
 * @param {string} options.projectId
 * @param {string} options.interventionType Retained, Enhanced or Created
 * @param {(feature: object) => number|null|undefined} options.readSize
 * @param {(value: number|null|undefined, feature?: object) => string} options.formatSize
 * @param {(value: number|null|undefined) => string} options.formatSizeTotal
 * @param {object[]} [options.leadingExtraColumns]
 * @param {object[]} [options.extraColumns]
 * @param {string} [options.returnUrl] Back link target for the details page.
 */
function buildPostInterventionHabitatGrid({
  features,
  projectId,
  interventionType,
  readSize,
  formatSize,
  formatSizeTotal,
  leadingExtraColumns = [],
  extraColumns = [],
  returnUrl
}) {
  return buildHabitatGrid({
    columns: buildColumns({
      interventionType,
      readSize,
      formatSize,
      formatSizeTotal,
      leadingExtraColumns,
      extraColumns,
      returnUrl
    }),
    features,
    projectId,
    readSize
  })
}

export {
  buildPostInterventionHabitatGrid,
  descriptiveSource,
  formatYears,
  habitatTabHeading,
  proposedValue,
  sourceValue
}
