import {
  HEDGEROWS_BASELINE_PATH,
  HEDGEROWS_HABITAT_KEY,
  HEDGEROWS_POST_INTERVENTION_PATH,
  HEDGEROWS_TRADING_SUMMARY_PATH,
  HEDGEROWS_TEXT,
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

const PAGE_HEADING = 'Baseline for hedgerows'
const RESULTS_HEADING = 'Hedgerows results'
const DETAILS_HEADING = 'Hedgerows details'

const page = {
  path: HEDGEROWS_BASELINE_PATH,
  tradingSummaryPath: HEDGEROWS_TRADING_SUMMARY_PATH,
  tradingSummaryHabitatKey: HEDGEROWS_HABITAT_KEY,
  tradingRulesLinkText: 'View hedgerows trading rules',
  pageHeading: PAGE_HEADING,
  resultsHeading: RESULTS_HEADING,
  detailsHeading: DETAILS_HEADING,
  label: HEDGEROWS_TEXT,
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
