import { formatHabitatUnits } from './format-habitat-values.js'
import { HABITAT_UPLOAD_TYPES } from './habitat-upload-types.js'
import {
  FIXED_STRATEGIC_SIGNIFICANCE,
  STATUS_COLUMN,
  TOTALS_LABEL,
  boldCell,
  buildHabitatGrid,
  buildRefCell,
  formatLabelAndScore,
  numericCell,
  textCell
} from './habitat-grid.js'

const BROAD_HABITAT_HEADER = 'Broad habitat'

const BROAD_HABITAT_COLUMN = {
  text: BROAD_HABITAT_HEADER,
  cell: (feature) => textCell(feature.broadType)
}

// BMD-1206 AC4: shown in a retained, enhanced or lost cell when the project
// has no such figures for the habitat, as a project with no post-intervention
// habitats has none.
const NO_OUTCOME_TEXT = 'No data'

// BMD-1206: what the post-intervention habitats do to each baseline habitat,
// in the order the columns are shown, each named by its key in the outcome.
const OUTCOME_COLUMNS = Object.freeze([
  { text: 'Retained', key: 'retained' },
  { text: 'Enhanced', key: 'enhanced' },
  { text: 'Lost', key: 'lost' }
])

/**
 * A retained, enhanced or lost cell: "{units} ({size})", sorted by its units
 * (BMD-1206 AC1–AC3, AC5), or "No data" when there is no figure (AC4). The
 * size is read and formatted as the Size column's is, so its rounding and its
 * "ha" or "km" suffix match.
 */
function outcomeCell(share, { readSize, formatSize }) {
  const units = formatHabitatUnits(share?.units)
  const size = share ? formatSize(readSize(share)) : ''
  // Numeric with no sort value, so it lines up under its right-aligned
  // heading as the figures do.
  if (!units || !size) {
    return numericCell(NO_OUTCOME_TEXT)
  }
  return numericCell(`${units} (${size})`, share.units)
}

function buildOutcomeColumns({ readSize, formatSize, outcomeFor }) {
  return OUTCOME_COLUMNS.map(({ text, key }) => ({
    text,
    numeric: true,
    cell: (feature) =>
      outcomeCell(outcomeFor(feature)?.[key], { readSize, formatSize })
  }))
}

function buildColumns({
  readSize,
  formatSize,
  formatSizeTotal,
  extraColumns,
  outcomeFor,
  returnUrl
}) {
  return [
    {
      text: 'Ref',
      cell: (feature, projectId) =>
        buildRefCell(
          feature,
          projectId,
          HABITAT_UPLOAD_TYPES.baseline.detailsRoute,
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
    },
    ...extraColumns,
    {
      text: 'Habitat type',
      cell: (feature) => textCell(feature.type)
    },
    {
      text: 'Distinctiveness',
      cell: (feature) =>
        textCell(
          formatLabelAndScore(
            feature.distinctiveness,
            feature.distinctivenessScore
          )
        )
    },
    {
      text: 'Condition',
      cell: (feature) =>
        textCell(formatLabelAndScore(feature.condition, feature.conditionScore))
    },
    {
      text: 'Strategic significance',
      cell: () => textCell(FIXED_STRATEGIC_SIGNIFICANCE)
    },
    ...buildOutcomeColumns({ readSize, formatSize, outcomeFor })
  ]
}

/**
 * Build the habitat-details grid (header, body rows and totals) for a baseline
 * page. Size display is supplied by the caller so area (ha) and linear (km)
 * pages can share the rest of the table.
 *
 * @param {object} options
 * @param {object[]} options.features
 * @param {string} options.projectId
 * @param {(feature: object) => number|null|undefined} options.readSize
 * @param {(value: number|null|undefined, feature?: object) => string} options.formatSize
 * @param {(value: number|null|undefined) => string} options.formatSizeTotal
 * @param {object[]} [options.extraColumns]
 * @param {(feature: object) => object|undefined} [options.outcomeFor] what
 *   the post-intervention habitats retain, enhance and lose of a feature, as
 *   the backend saves it in `postIntervention.baselineOutcomes`; undefined
 *   when there is none
 * @param {string} [options.returnUrl] the page the grid is on, where the
 *   details page's Back and Cancel return to
 */
function buildBaselineHabitatGrid({
  features,
  projectId,
  readSize,
  formatSize,
  formatSizeTotal,
  extraColumns = [],
  outcomeFor = () => undefined,
  returnUrl
}) {
  return buildHabitatGrid({
    columns: buildColumns({
      readSize,
      formatSize,
      formatSizeTotal,
      extraColumns,
      outcomeFor,
      returnUrl
    }),
    features,
    projectId,
    readSize
  })
}

export {
  BROAD_HABITAT_COLUMN,
  BROAD_HABITAT_HEADER,
  NO_OUTCOME_TEXT,
  buildBaselineHabitatGrid
}
