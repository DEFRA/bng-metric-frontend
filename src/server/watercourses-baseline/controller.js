import {
  WATERCOURSES_BASELINE_PATH,
  WATERCOURSES_HABITAT_KEY,
  WATERCOURSES_TRADING_SUMMARY_PATH
} from '../common/helpers/unit-type-navigation.js'
import { watercoursesInterventionSummary } from '../common/helpers/unit-summary.js'
import {
  createLinearHabitatBaselineColumnsController,
  createLinearHabitatBaselineController
} from '../common/helpers/create-linear-habitat-baseline-controller.js'
import { WATERCOURSES_TOTAL_KEY } from '../common/constants.js'
import { watercourseTradingRulesStatus } from '../common/helpers/trading-rules-status.js'
import { pageText, pageTextOf } from '../common/page-content/page-content.js'

const watercoursesBaselineText = pageTextOf('watercourses-baseline')

const PAGE_HEADING = watercoursesBaselineText('heading')
const RESULTS_HEADING = watercoursesBaselineText('resultsHeading')
const DETAILS_HEADING = watercoursesBaselineText('detailsHeading')

const page = {
  path: WATERCOURSES_BASELINE_PATH,
  pageHeading: PAGE_HEADING,
  resultsHeading: RESULTS_HEADING,
  detailsHeading: DETAILS_HEADING,
  unitType: 'watercourses',
  habitatKey: WATERCOURSES_HABITAT_KEY,
  unitsKey: WATERCOURSES_TOTAL_KEY,
  buildIntervention: watercoursesInterventionSummary,
  tradingRulesStatus: watercourseTradingRulesStatus,
  tradingSummaryPath: WATERCOURSES_TRADING_SUMMARY_PATH,
  tradingSummaryHabitatKey: WATERCOURSES_HABITAT_KEY,
  tradingRulesLinkText: pageText(
    'unit-type-summary',
    'viewWatercoursesTradingRules'
  )
}

export const getController = createLinearHabitatBaselineController(page)

export const columnsController =
  createLinearHabitatBaselineColumnsController(page)
