import {
  AREA_BASELINE_PATH,
  AREA_POST_INTERVENTION_PATH,
  AREA_TRADING_SUMMARY_PATH,
  projectPageHref
} from '../common/helpers/unit-type-navigation.js'
import {
  areaInterventionAction,
  areaInterventionSummary,
  areaUnits
} from '../common/helpers/unit-summary.js'
import { collectAreaFeatures } from '../common/helpers/area-features.js'
import { formatAreaHectares } from '../common/helpers/format-habitat-values.js'
import { BROAD_HABITAT_COLUMN } from '../common/helpers/baseline-habitat-grid.js'
import {
  createHabitatBaselineColumnsController,
  createHabitatBaselineController
} from '../common/helpers/create-habitat-baseline-controller.js'
import { areaTradingRulesStatus } from '../common/helpers/trading-rules-status.js'
import { pageTextOf } from '../common/page-content/page-content.js'

const areaBaselineText = pageTextOf('area-baseline')

const PAGE_HEADING = areaBaselineText('heading')
const RESULTS_HEADING = areaBaselineText('resultsHeading')
const DETAILS_HEADING = areaBaselineText('detailsHeading')

const page = {
  path: AREA_BASELINE_PATH,
  tradingSummaryPath: AREA_TRADING_SUMMARY_PATH,
  pageHeading: PAGE_HEADING,
  resultsHeading: RESULTS_HEADING,
  detailsHeading: DETAILS_HEADING,
  unitType: 'area',
  collectFeatures: (project) => collectAreaFeatures(project),
  baselineUnits: (project) => areaUnits(project?.baseline?.units),
  buildIntervention: areaInterventionSummary,
  interventionAction: (projectId) =>
    areaInterventionAction(
      projectPageHref(projectId, AREA_POST_INTERVENTION_PATH)
    ),
  tradingRulesStatus: areaTradingRulesStatus,
  readSize: (feature) => feature.sizeSquareMetres,
  formatSize: formatAreaHectares,
  formatSizeTotal: formatAreaHectares,
  extraColumns: [BROAD_HABITAT_COLUMN]
}

export const getController = createHabitatBaselineController(page)

export const columnsController = createHabitatBaselineColumnsController(page)
