import {
  HEDGEROWS_BASELINE_PATH,
  HEDGEROWS_HABITAT_KEY,
  HEDGEROWS_POST_INTERVENTION_PATH,
  HEDGEROWS_TRADING_SUMMARY_PATH,
  HEDGEROWS_TEXT,
  projectPageHref
} from '../common/helpers/unit-type-navigation.js'
import {
  hedgerowsBaselineAction,
  hedgerowsInterventionSummary
} from '../common/helpers/unit-summary.js'
import {
  createHabitatPostInterventionColumnsController,
  createHabitatPostInterventionController
} from '../common/helpers/create-habitat-post-intervention-controller.js'
import { createdZeroUnitsDisplay } from '../common/helpers/created-zero-units-display.js'
import { HEDGEROWS_TOTAL_KEY } from '../common/constants.js'
import { hedgerowTradingRulesStatus } from '../common/helpers/trading-rules-status.js'
import {
  formatLengthKmDisplay,
  formatTotalLengthSize
} from '../common/helpers/format-habitat-values.js'

const PAGE_HEADING = 'Post intervention for hedgerows'
const RESULTS_HEADING = 'Hedgerows results'
const DETAILS_HEADING = 'Hedgerow habitat details'

const page = {
  path: HEDGEROWS_POST_INTERVENTION_PATH,
  tradingSummaryPath: HEDGEROWS_TRADING_SUMMARY_PATH,
  tradingSummaryHabitatKey: HEDGEROWS_HABITAT_KEY,
  tradingRulesLinkText: 'View hedgerows trading rules',
  pageHeading: PAGE_HEADING,
  resultsHeading: RESULTS_HEADING,
  detailsHeading: DETAILS_HEADING,
  label: HEDGEROWS_TEXT,
  habitatNoun: 'hedgerow',
  habitatKey: HEDGEROWS_HABITAT_KEY,
  // BMD-1046 AC2: an incomplete Enhanced hedgerow shows zero units too.
  prepareProjectForDisplay: createdZeroUnitsDisplay(HEDGEROWS_HABITAT_KEY, {
    includeEnhanced: true
  }),
  readSize: (feature) => feature.sizeMetres,
  formatSize: formatLengthKmDisplay,
  formatSizeTotal: formatTotalLengthSize,
  baselineUnits: (project) => project?.baseline?.units?.[HEDGEROWS_TOTAL_KEY],
  buildIntervention: hedgerowsInterventionSummary,
  tradingRulesStatus: hedgerowTradingRulesStatus,
  baselineAction: (projectId) =>
    hedgerowsBaselineAction(projectPageHref(projectId, HEDGEROWS_BASELINE_PATH))
}

export const getController = createHabitatPostInterventionController(page)

export const columnsController =
  createHabitatPostInterventionColumnsController(page)
