import {
  HEDGEROWS_HABITAT_KEY,
  HEDGEROWS_SUMMARY_PATH,
  HEDGEROWS_TRADING_SUMMARY_PATH
} from '../common/helpers/unit-type-navigation.js'
import {
  buildBandStatusRows,
  buildCascadeBandSection,
  buildMediumSection,
  buildUnitChangeGrid,
  createTradingSummaryController,
  habitatsIn,
  unitChangeCell
} from '../common/helpers/trading-summary.js'
import { pageTextOf } from '../common/page-content/page-content.js'

const hedgerowsTradingSummaryText = pageTextOf('hedgerows-trading-summary')
const tradingSummaryText = pageTextOf('trading-summary')

const PAGE_HEADING = hedgerowsTradingSummaryText('heading')
const MEDIUM_DEFICIT_LABEL = hedgerowsTradingSummaryText('mediumDeficit')
const VERY_LOW_NET_CHANGE_LABEL =
  hedgerowsTradingSummaryText('veryLowNetChange')
const AVAILABLE_FOR_VERY_LOW_LABEL = hedgerowsTradingSummaryText(
  'availableForVeryLow'
)
const UNIT_CHANGE_COLUMNS = [
  tradingSummaryText('habitatTypeColumn'),
  tradingSummaryText('unitChangeColumn')
]
const TOTAL_UNIT_CHANGE = hedgerowsTradingSummaryText('totalUnitChange')

// Bands as the reference data spells them.
const MEDIUM = 'Medium'
const LOW = 'Low'
const VERY_LOW = 'V.Low'

function habitatRow(habitat) {
  return [{ text: habitat.habitatType }, unitChangeCell(habitat.netUnitChange)]
}

function unitChangeGrid(habitats, total) {
  return buildUnitChangeGrid({
    columns: UNIT_CHANGE_COLUMNS,
    rows: habitats.map(habitatRow),
    totalsLabel: TOTAL_UNIT_CHANGE,
    totalsValue: total
  })
}

/**
 * The units a band makes available to the band below it: its figure when
 * positive, otherwise none. A deficit is never carried down, so a band can't
 * be shown as offsetting the next one with negative units. This is the same
 * cascade bng-library uses to work out the cumulative figures.
 *
 * @param {number | null | undefined} figure
 */
function carriedDown(figure) {
  return Math.max(0, figure ?? 0)
}

/**
 * Hedgerows trade on distinctiveness band alone, with no broad-habitat
 * grouping, across three bands: Medium, Low and Very low. Availability
 * cascades from Medium to Low and from Low to Very low. High and very high
 * distinctiveness are outside these trading rules. Null when no figures were
 * saved.
 */
function buildTradingSections(project) {
  const figures = project?.postIntervention?.tradingRules?.hedgerows

  if (!figures) {
    return null
  }

  const statuses = project?.tradingRuleStatuses?.hedgerows
  const habitats = figures.habitatTypes ?? []
  const mediumHabitats = habitatsIn(habitats, MEDIUM)
  const lowHabitats = habitatsIn(habitats, LOW)
  const veryLowHabitats = habitatsIn(habitats, VERY_LOW)

  return {
    statusRows: buildBandStatusRows(
      [
        {
          label: tradingSummaryText('medium'),
          key: 'medium',
          present: mediumHabitats.length > 0
        },
        {
          label: tradingSummaryText('low'),
          key: 'low',
          present: lowHabitats.length > 0
        },
        {
          label: tradingSummaryText('veryLow'),
          key: 'veryLow',
          present: veryLowHabitats.length > 0
        }
      ],
      statuses
    ),
    medium:
      mediumHabitats.length > 0
        ? buildMediumSection({
            deficit: figures.medium?.netUnitChange,
            deficitLabel: MEDIUM_DEFICIT_LABEL,
            status: statuses?.medium,
            grids: [
              unitChangeGrid(mediumHabitats, figures.medium?.netUnitChange)
            ]
          })
        : null,
    low:
      lowHabitats.length > 0
        ? buildCascadeBandSection({
            netUnitChange: figures.low?.netUnitChange,
            availableUnits: carriedDown(figures.medium?.netUnitChange),
            cumulativeAvailability: figures.low?.cumulativeAvailability,
            status: statuses?.low,
            columns: UNIT_CHANGE_COLUMNS,
            rows: lowHabitats.map(habitatRow),
            totalsLabel: TOTAL_UNIT_CHANGE
          })
        : null,
    veryLow:
      veryLowHabitats.length > 0
        ? buildCascadeBandSection({
            netUnitChange: figures.veryLow?.netUnitChange,
            netChangeLabel: VERY_LOW_NET_CHANGE_LABEL,
            availableUnits: carriedDown(figures.low?.cumulativeAvailability),
            availableLabel: AVAILABLE_FOR_VERY_LOW_LABEL,
            cumulativeAvailability: figures.veryLow?.cumulativeAvailability,
            status: statuses?.veryLow,
            columns: UNIT_CHANGE_COLUMNS,
            rows: veryLowHabitats.map(habitatRow),
            totalsLabel: TOTAL_UNIT_CHANGE
          })
        : null
  }
}

export const getController = createTradingSummaryController({
  view: 'hedgerows-trading-summary/index',
  summaryPath: HEDGEROWS_SUMMARY_PATH,
  pagePath: HEDGEROWS_TRADING_SUMMARY_PATH,
  pageHeading: PAGE_HEADING,
  habitatKey: HEDGEROWS_HABITAT_KEY,
  buildTrading: buildTradingSections
})
