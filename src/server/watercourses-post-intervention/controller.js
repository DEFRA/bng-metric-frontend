import {
  WATERCOURSES_BASELINE_PATH,
  WATERCOURSES_HABITAT_KEY,
  WATERCOURSES_POST_INTERVENTION_PATH,
  WATERCOURSES_TRADING_SUMMARY_PATH,
  projectPageHref
} from '../common/helpers/unit-type-navigation.js'
import {
  watercoursesBaselineAction,
  watercoursesInterventionSummary
} from '../common/helpers/unit-summary.js'
import {
  createHabitatPostInterventionColumnsController,
  createHabitatPostInterventionController
} from '../common/helpers/create-habitat-post-intervention-controller.js'
import { WATERCOURSES_TOTAL_KEY } from '../common/constants.js'
import {
  formatLengthKmDisplay,
  formatTotalLengthSize
} from '../common/helpers/format-habitat-values.js'
import { buildWatercourseExtraColumns } from '../common/helpers/watercourse-post-intervention-grid.js'
import { watercourseTradingRulesStatus } from '../common/helpers/trading-rules-status.js'
import { prepareCreatedWatercourseListDisplay } from './created-watercourse-list-display.js'
import { pageText, pageTextOf } from '../common/page-content/page-content.js'

const watercoursesPostInterventionText = pageTextOf(
  'watercourses-post-intervention'
)

const PAGE_HEADING = watercoursesPostInterventionText('heading')
const RESULTS_HEADING = watercoursesPostInterventionText('resultsHeading')
const DETAILS_HEADING = watercoursesPostInterventionText('detailsHeading')

const page = {
  path: WATERCOURSES_POST_INTERVENTION_PATH,
  pageHeading: PAGE_HEADING,
  resultsHeading: RESULTS_HEADING,
  detailsHeading: DETAILS_HEADING,
  unitType: 'watercourses',
  tabHeadings: {
    retained: watercoursesPostInterventionText('retainedHeading'),
    enhanced: watercoursesPostInterventionText('enhancedHeading'),
    created: watercoursesPostInterventionText('createdHeading')
  },
  habitatKey: WATERCOURSES_HABITAT_KEY,
  readSize: (feature) => feature.sizeMetres,
  formatSize: formatLengthKmDisplay,
  formatSizeTotal: formatTotalLengthSize,
  buildExtraColumns: buildWatercourseExtraColumns,
  baselineUnits: (project) =>
    project?.baseline?.units?.[WATERCOURSES_TOTAL_KEY],
  buildIntervention: watercoursesInterventionSummary,
  baselineAction: (projectId) =>
    watercoursesBaselineAction(
      projectPageHref(projectId, WATERCOURSES_BASELINE_PATH)
    ),
  tradingRulesStatus: watercourseTradingRulesStatus,
  tradingSummaryPath: WATERCOURSES_TRADING_SUMMARY_PATH,
  tradingSummaryHabitatKey: WATERCOURSES_HABITAT_KEY,
  tradingRulesLinkText: pageText(
    'unit-type-summary',
    'viewWatercoursesTradingRules'
  ),
  prepareProjectForDisplay: prepareCreatedWatercourseListDisplay
}

export const getController = createHabitatPostInterventionController(page)

export const columnsController =
  createHabitatPostInterventionColumnsController(page)
