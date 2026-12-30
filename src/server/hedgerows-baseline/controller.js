import {
  HEDGEROWS_BASELINE_PATH,
  HEDGEROWS_HABITAT_KEY,
  HEDGEROWS_POST_INTERVENTION_PATH,
  HEDGEROWS_TRADING_SUMMARY_PATH,
  projectPageHref
} from '../common/helpers/unit-type-navigation.js'
import {
  hedgerowsInterventionAction,
  hedgerowsInterventionSummary
} from '../common/helpers/unit-summary.js'
import {
  createLinearHabitatBaselineColumnsController,
  createLinearHabitatBaselineController
} from '../common/helpers/create-linear-habitat-baseline-controller.js'
import { HEDGEROWS_TOTAL_KEY } from '../common/constants.js'
import { hedgerowTradingRulesStatus } from '../common/helpers/trading-rules-status.js'
import { pageText, pageTextOf } from '../common/page-content/page-content.js'

const hedgerowsBaselineText = pageTextOf('hedgerows-baseline')

const PAGE_HEADING = hedgerowsBaselineText('heading')
const RESULTS_HEADING = hedgerowsBaselineText('resultsHeading')
const DETAILS_HEADING = hedgerowsBaselineText('detailsHeading')

const page = {
  path: HEDGEROWS_BASELINE_PATH,
  tradingSummaryPath: HEDGEROWS_TRADING_SUMMARY_PATH,
  tradingSummaryHabitatKey: HEDGEROWS_HABITAT_KEY,
  tradingRulesLinkText: pageText(
    'unit-type-summary',
    'viewHedgerowsTradingRules'
  ),
  pageHeading: PAGE_HEADING,
  resultsHeading: RESULTS_HEADING,
  detailsHeading: DETAILS_HEADING,
  unitType: 'hedgerows',
  habitatKey: HEDGEROWS_HABITAT_KEY,
  unitsKey: HEDGEROWS_TOTAL_KEY,
  buildIntervention: hedgerowsInterventionSummary,
  tradingRulesStatus: hedgerowTradingRulesStatus,
  interventionAction: (projectId) =>
    hedgerowsInterventionAction(
      projectPageHref(projectId, HEDGEROWS_POST_INTERVENTION_PATH)
    )
}

export const getController = createLinearHabitatBaselineController(page)

export const columnsController =
  createLinearHabitatBaselineColumnsController(page)
