import { AREA_HABITATS_KEY } from '../common/constants.js'
import {
  AREA_BASELINE_PATH,
  AREA_HABITATS_TEXT,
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

const PAGE_HEADING = 'Baseline for area habitats'
const RESULTS_HEADING = 'Area habitat results'
const DETAILS_HEADING = 'Area habitat details'

const page = {
  path: AREA_BASELINE_PATH,
  tradingSummaryPath: AREA_TRADING_SUMMARY_PATH,
  tradingSummaryUnitType: AREA_HABITATS_KEY,
  pageHeading: PAGE_HEADING,
  resultsHeading: RESULTS_HEADING,
  detailsHeading: DETAILS_HEADING,
  label: AREA_HABITATS_TEXT,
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
