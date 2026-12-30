import { prepareCreatedAreaListDisplay } from './created-area-list-display.js'
import {
  AREA_BASELINE_PATH,
  AREA_POST_INTERVENTION_PATH,
  AREA_TRADING_SUMMARY_PATH,
  projectPageHref
} from '../common/helpers/unit-type-navigation.js'
import {
  areaBaselineAction,
  areaInterventionSummary,
  areaUnits
} from '../common/helpers/unit-summary.js'
import { collectAreaFeatures } from '../common/helpers/area-features.js'
import {
  createHabitatPostInterventionColumnsController,
  createHabitatPostInterventionController
} from '../common/helpers/create-habitat-post-intervention-controller.js'
import { buildAreaLeadingExtraColumns } from '../common/helpers/area-post-intervention-grid.js'
import { formatAreaHectares } from '../common/helpers/format-habitat-values.js'
import { areaTradingRulesStatus } from '../common/helpers/trading-rules-status.js'
import { pageTextOf } from '../common/page-content/page-content.js'

const areaPostInterventionText = pageTextOf('area-post-intervention')

const PAGE_HEADING = areaPostInterventionText('heading')
const RESULTS_HEADING = areaPostInterventionText('resultsHeading')
const DETAILS_HEADING = areaPostInterventionText('detailsHeading')

const page = {
  path: AREA_POST_INTERVENTION_PATH,
  tradingSummaryPath: AREA_TRADING_SUMMARY_PATH,
  pageHeading: PAGE_HEADING,
  resultsHeading: RESULTS_HEADING,
  detailsHeading: DETAILS_HEADING,
  unitType: 'area',
  tabHeadings: {
    retained: areaPostInterventionText('retainedHeading'),
    enhanced: areaPostInterventionText('enhancedHeading'),
    created: areaPostInterventionText('createdHeading')
  },
  collectFeatures: collectAreaFeatures,
  prepareProjectForDisplay: prepareCreatedAreaListDisplay,
  readSize: (feature) => feature.sizeSquareMetres,
  formatSize: formatAreaHectares,
  formatSizeTotal: formatAreaHectares,
  buildLeadingExtraColumns: buildAreaLeadingExtraColumns,
  baselineUnits: (project) => areaUnits(project?.baseline?.units),
  buildIntervention: areaInterventionSummary,
  tradingRulesStatus: areaTradingRulesStatus,
  baselineAction: (projectId) =>
    areaBaselineAction(projectPageHref(projectId, AREA_BASELINE_PATH))
}

export const getController = createHabitatPostInterventionController(page)

export const columnsController =
  createHabitatPostInterventionColumnsController(page)
