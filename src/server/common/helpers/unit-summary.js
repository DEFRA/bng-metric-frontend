import { HEDGEROWS_TOTAL_KEY, WATERCOURSES_TOTAL_KEY } from '../constants.js'
import { pageText } from '../page-content/page-content.js'

const SIGNIFICANT_FIGURES = 15
const DECIMAL_PLACES = 2
const ZERO_UNITS_DISPLAY = '0.00'
const NEGATIVE_ZERO_UNITS_DISPLAY = '-0.00'
const NET_GAIN_TARGET_PERCENTAGE = 10
const NO_POST_INTERVENTION_PERCENTAGE = -100
const NOT_AVAILABLE = pageText('unit-type-summary', 'notAvailable')
const NOT_APPLICABLE = pageText('unit-type-summary', 'notApplicable')
const AREA_BASELINE_ACTION_TEXT = pageText(
  'unit-type-summary',
  'viewAreaBaseline'
)
const HEDGEROWS_BASELINE_ACTION_TEXT = pageText(
  'unit-type-summary',
  'viewHedgerowsBaseline'
)
const WATERCOURSES_BASELINE_ACTION_TEXT = pageText(
  'unit-type-summary',
  'viewWatercoursesBaseline'
)
const WATERCOURSES_INTERVENTION_ACTION_TEXT = pageText(
  'unit-type-summary',
  'viewWatercoursesPostIntervention'
)
const DEFAULT_INTERVENTION_ACTION_TEXT = pageText(
  'unit-type-summary',
  'viewPostIntervention'
)
const AREA_INTERVENTION_ACTION_TEXT = pageText(
  'unit-type-summary',
  'viewAreaPostIntervention'
)
const HEDGEROWS_INTERVENTION_ACTION_TEXT = pageText(
  'unit-type-summary',
  'viewHedgerowsPostIntervention'
)
// Each unit type as its panel of figures names it, by the id the panel has on
// the page.
const UNIT_TYPE_PANELS = Object.freeze({
  area: {
    id: 'area-habitats',
    label: pageText('unit-type-summary', 'areaHabitats')
  },
  hedgerows: {
    id: 'hedgerows',
    label: pageText('unit-type-summary', 'hedgerows')
  },
  watercourses: {
    id: 'watercourses',
    label: pageText('unit-type-summary', 'watercourses')
  }
})
const PERCENTAGE_DIVISOR = 100
const MIN_UNIT_DEFICIT = 0

function createBaselineAction(text, href) {
  const action = { text }

  if (href) {
    action.href = href
  }

  return action
}

function areaBaselineAction(href) {
  return createBaselineAction(AREA_BASELINE_ACTION_TEXT, href)
}

function areaInterventionAction(href) {
  return createBaselineAction(AREA_INTERVENTION_ACTION_TEXT, href)
}

function hedgerowsBaselineAction(href) {
  return createBaselineAction(HEDGEROWS_BASELINE_ACTION_TEXT, href)
}

function watercoursesBaselineAction(href) {
  return createBaselineAction(WATERCOURSES_BASELINE_ACTION_TEXT, href)
}

function watercoursesInterventionAction(href) {
  return createBaselineAction(WATERCOURSES_INTERVENTION_ACTION_TEXT, href)
}

function hedgerowsInterventionAction(href) {
  return createBaselineAction(HEDGEROWS_INTERVENTION_ACTION_TEXT, href)
}

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value)
}

function normaliseUnits(value) {
  return isFiniteNumber(value) ? value : 0
}

function formatUnits(value) {
  const normalised = normaliseUnits(value)
  const rounded = Number(normalised.toPrecision(SIGNIFICANT_FIGURES))
  const formatted = rounded.toFixed(DECIMAL_PLACES)
  return formatted === NEGATIVE_ZERO_UNITS_DISPLAY
    ? ZERO_UNITS_DISPLAY
    : formatted
}

/** A figure with its unit, as in "12.34 units". */
function unitsText(value) {
  return pageText('common', 'units', { units: formatUnits(value) })
}

function formatOptionalUnits(value) {
  return isFiniteNumber(value) ? unitsText(value) : NOT_AVAILABLE
}

function areaUnits(units, missingValue = 0) {
  const habitatsTotal = units?.habitatsTotal
  const treesTotal = units?.treesTotal

  if (!isFiniteNumber(habitatsTotal) && !isFiniteNumber(treesTotal)) {
    return missingValue
  }

  return normaliseUnits(habitatsTotal) + normaliseUnits(treesTotal)
}

function areaInterventionSummary(units) {
  return {
    units: areaUnits(units, null),
    netUnitChange: units?.habitatsNetUnitChange,
    netPercentageChange: units?.habitatsNetUnitChangePercentage
  }
}

function hedgerowsInterventionSummary(units) {
  return {
    units: units?.[HEDGEROWS_TOTAL_KEY],
    netUnitChange: units?.hedgerowsNetUnitChange,
    netPercentageChange: units?.hedgerowsNetUnitChangePercentage
  }
}

function watercoursesInterventionSummary(units) {
  return {
    units: units?.[WATERCOURSES_TOTAL_KEY],
    netUnitChange: units?.watercoursesNetUnitChange,
    netPercentageChange: units?.watercoursesNetUnitChangePercentage
  }
}

function percentageSummary(value) {
  if (!isFiniteNumber(value)) {
    return { netPercentageChange: NOT_AVAILABLE, status: null }
  }

  const formattedPercentage = formatUnits(value)
  const targetMet = Number(formattedPercentage) >= NET_GAIN_TARGET_PERCENTAGE

  return {
    netPercentageChange: `${formattedPercentage}%`,
    status: {
      text: targetMet
        ? pageText('unit-type-summary', 'targetMet')
        : pageText('unit-type-summary', 'targetNotMet'),
      classes: targetMet ? 'govuk-tag--green' : 'govuk-tag--red'
    }
  }
}

function resolveInterventionAction(
  hasIntervention,
  uploadHref,
  interventionAction
) {
  if (!hasIntervention) {
    return {
      text: pageText('unit-type-summary', 'uploadPostIntervention'),
      href: uploadHref
    }
  }

  if (interventionAction === undefined) {
    return { text: DEFAULT_INTERVENTION_ACTION_TEXT }
  }

  return interventionAction
}

function buildPostInterventionSummary(
  intervention,
  uploadHref,
  postInterventionOnly,
  interventionAction
) {
  const hasStandardIntervention = Boolean(intervention) && !postInterventionOnly

  return {
    heading: hasStandardIntervention
      ? pageText('unit-type-summary', 'postIntervention')
      : pageText('unit-type-summary', 'postInterventionNone'),
    units: intervention
      ? formatOptionalUnits(intervention.units)
      : unitsText(0),
    action: resolveInterventionAction(
      Boolean(intervention),
      uploadHref,
      interventionAction
    )
  }
}

function buildTargetsSummary({
  baselineUnits,
  postInterventionUnits,
  postInterventionOnly = false
}) {
  const unitsRequired =
    baselineUnits * (1 + NET_GAIN_TARGET_PERCENTAGE / PERCENTAGE_DIVISOR)
  const unitDeficit = isFiniteNumber(postInterventionUnits)
    ? Math.max(MIN_UNIT_DEFICIT, unitsRequired - postInterventionUnits)
    : null

  return {
    targetPercentage: postInterventionOnly
      ? { text: NOT_APPLICABLE }
      : { text: `${NET_GAIN_TARGET_PERCENTAGE}%` },
    unitsRequired: unitsText(unitsRequired),
    unitDeficit: formatOptionalUnits(unitDeficit)
  }
}

function panelFor(unitType) {
  const panel = UNIT_TYPE_PANELS[unitType]
  if (!panel) {
    throw new Error(`No unit summary for unit type "${unitType}"`)
  }
  return panel
}

function buildUnitSummary({
  unitType,
  baselineUnits,
  uploadHref,
  intervention,
  headingHref,
  postInterventionOnly = false,
  baselineAction = null,
  interventionAction,
  tradingRulesStatus = null,
  tradingRulesHref,
  tradingRulesLinkText = pageText('unit-type-summary', 'viewAreaTradingRules')
}) {
  const normalisedBaseline = normaliseUnits(baselineUnits)
  const hasIntervention = Boolean(intervention)
  let percentage =
    normalisedBaseline > 0 ? NO_POST_INTERVENTION_PERCENTAGE : null
  let netUnitChange = -normalisedBaseline

  if (hasIntervention) {
    percentage = intervention.netPercentageChange
    netUnitChange = intervention.netUnitChange
  }

  const percentageSummaryDisplay = postInterventionOnly
    ? { netPercentageChange: NOT_APPLICABLE, status: null }
    : percentageSummary(percentage)

  return {
    ...panelFor(unitType),
    headingHref,
    ...percentageSummaryDisplay,
    tradingRules: tradingRulesHref
      ? {
          text: tradingRulesLinkText,
          href: tradingRulesHref,
          status: tradingRulesStatus
        }
      : {
          text: pageText('unit-type-summary', 'viewTradingRules'),
          status: tradingRulesStatus
        },
    baseline: {
      units: unitsText(normalisedBaseline),
      action: postInterventionOnly ? null : baselineAction
    },
    postIntervention: buildPostInterventionSummary(
      intervention,
      uploadHref,
      postInterventionOnly,
      interventionAction
    ),
    netUnitChange: hasIntervention
      ? formatOptionalUnits(netUnitChange)
      : unitsText(netUnitChange)
  }
}

export {
  NET_GAIN_TARGET_PERCENTAGE,
  NO_POST_INTERVENTION_PERCENTAGE,
  areaBaselineAction,
  areaInterventionAction,
  areaInterventionSummary,
  areaUnits,
  buildTargetsSummary,
  buildUnitSummary,
  formatOptionalUnits,
  formatUnits,
  hedgerowsBaselineAction,
  hedgerowsInterventionAction,
  hedgerowsInterventionSummary,
  isFiniteNumber,
  normaliseUnits,
  percentageSummary,
  unitsText,
  watercoursesBaselineAction,
  watercoursesInterventionAction,
  watercoursesInterventionSummary
}
