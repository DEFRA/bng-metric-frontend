import { AREA_HABITATS_KEY } from '../common/constants.js'
import { prepareCreatedAreaListDisplay } from './created-area-list-display.js'
import {
  AREA_BASELINE_PATH,
  AREA_HABITATS_TEXT,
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

const PAGE_HEADING = 'Post intervention for area habitats'
const RESULTS_HEADING = 'Area habitat results'
const DETAILS_HEADING = 'Area habitat details'

const page = {
  path: AREA_POST_INTERVENTION_PATH,
  tradingSummaryPath: AREA_TRADING_SUMMARY_PATH,
  tradingSummaryUnitType: AREA_HABITATS_KEY,
  pageHeading: PAGE_HEADING,
  resultsHeading: RESULTS_HEADING,
  detailsHeading: DETAILS_HEADING,
  label: AREA_HABITATS_TEXT,
  habitatNoun: 'area',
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
