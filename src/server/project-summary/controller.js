import { uploadFileHref } from '../common/helpers/upload-file-navigation.js'
import {
  hasBaselineData,
  hasPostInterventionOnlyHabitat,
  projectHasHabitatData
} from '../common/helpers/project-state.js'
import { fetchProjectOrThrow } from '../common/helpers/fetch-project.js'
import {
  AREA_BASELINE_PATH,
  AREA_POST_INTERVENTION_PATH,
  AREA_SUMMARY_PATH,
  AREA_TRADING_SUMMARY_PATH,
  HEDGEROWS_BASELINE_PATH,
  HEDGEROWS_HABITAT_KEY,
  HEDGEROWS_POST_INTERVENTION_PATH,
  HEDGEROWS_SUMMARY_PATH,
  HEDGEROWS_TRADING_SUMMARY_PATH,
  PROJECT_SUMMARY_PATH,
  WATERCOURSES_BASELINE_PATH,
  WATERCOURSES_POST_INTERVENTION_PATH,
  WATERCOURSES_HABITAT_KEY,
  WATERCOURSES_SUMMARY_PATH,
  WATERCOURSES_TRADING_SUMMARY_PATH,
  buildUnitTypeNavigation,
  projectPageHref
} from '../common/helpers/unit-type-navigation.js'
import {
  areaBaselineAction,
  areaInterventionAction,
  areaInterventionSummary,
  areaUnits,
  buildUnitSummary,
  hedgerowsBaselineAction,
  hedgerowsInterventionAction,
  hedgerowsInterventionSummary,
  watercoursesBaselineAction,
  watercoursesInterventionAction,
  watercoursesInterventionSummary
} from '../common/helpers/unit-summary.js'
import {
  areaTradingRulesStatus,
  hedgerowTradingRulesStatus,
  watercourseTradingRulesStatus
} from '../common/helpers/trading-rules-status.js'
import { buildActionRows } from './action-rows.js'
import { buildSiteDetails } from './site-details.js'
import {
  HEDGEROWS_TOTAL_KEY,
  WATERCOURSES_TOTAL_KEY
} from '../common/constants.js'
import { pageText } from '../common/page-content/page-content.js'
import { DEFAULT_PROJECT_NAME } from '../common/helpers/default-project-name.js'

const PAGE_HEADING = pageText('project-summary', 'heading')

function buildUnitTypeSummary(
  unitType,
  postInterventionUnits,
  uploadHref,
  hasPostIntervention
) {
  const intervention = hasPostIntervention
    ? unitType.buildIntervention(postInterventionUnits)
    : null

  return buildUnitSummary({
    unitType: unitType.key,
    baselineUnits: unitType.baselineUnits,
    uploadHref,
    intervention,
    headingHref: unitType.href,
    postInterventionOnly: unitType.postInterventionOnly,
    baselineAction: unitType.baselineAction,
    interventionAction: unitType.interventionAction,
    tradingRulesStatus: unitType.tradingRulesStatus ?? null,
    tradingRulesHref: unitType.tradingRulesHref,
    tradingRulesLinkText: unitType.tradingRulesLinkText
  })
}

function buildProjectUnitTypes(project, projectId, baselineUnits) {
  return [
    {
      visible: true,
      key: 'area',
      href: projectPageHref(projectId, AREA_SUMMARY_PATH),
      baselineAction: areaBaselineAction(
        projectPageHref(projectId, AREA_BASELINE_PATH)
      ),
      interventionAction: areaInterventionAction(
        projectPageHref(projectId, AREA_POST_INTERVENTION_PATH)
      ),
      baselineUnits: areaUnits(baselineUnits),
      buildIntervention: areaInterventionSummary,
      tradingRulesStatus: areaTradingRulesStatus(project),
      tradingRulesHref: project?.postIntervention
        ? projectPageHref(projectId, AREA_TRADING_SUMMARY_PATH)
        : null
    },
    {
      visible: projectHasHabitatData(project, HEDGEROWS_HABITAT_KEY),
      key: 'hedgerows',
      href: projectPageHref(projectId, HEDGEROWS_SUMMARY_PATH),
      baselineUnits: baselineUnits?.[HEDGEROWS_TOTAL_KEY],
      baselineAction: hedgerowsBaselineAction(
        projectPageHref(projectId, HEDGEROWS_BASELINE_PATH)
      ),
      interventionAction: hedgerowsInterventionAction(
        projectPageHref(projectId, HEDGEROWS_POST_INTERVENTION_PATH)
      ),
      postInterventionOnly: hasPostInterventionOnlyHabitat(
        project,
        HEDGEROWS_HABITAT_KEY
      ),
      buildIntervention: hedgerowsInterventionSummary,
      tradingRulesStatus: hedgerowTradingRulesStatus(project),
      tradingRulesHref:
        project?.postIntervention &&
        projectHasHabitatData(project, HEDGEROWS_HABITAT_KEY)
          ? projectPageHref(projectId, HEDGEROWS_TRADING_SUMMARY_PATH)
          : null,
      tradingRulesLinkText: pageText(
        'unit-type-summary',
        'viewHedgerowsTradingRules'
      )
    },
    {
      visible: projectHasHabitatData(project, WATERCOURSES_HABITAT_KEY),
      key: 'watercourses',
      href: projectPageHref(projectId, WATERCOURSES_SUMMARY_PATH),
      baselineUnits: baselineUnits?.[WATERCOURSES_TOTAL_KEY],
      baselineAction: watercoursesBaselineAction(
        projectPageHref(projectId, WATERCOURSES_BASELINE_PATH)
      ),
      interventionAction: watercoursesInterventionAction(
        projectPageHref(projectId, WATERCOURSES_POST_INTERVENTION_PATH)
      ),
      postInterventionOnly: hasPostInterventionOnlyHabitat(
        project,
        WATERCOURSES_HABITAT_KEY
      ),
      buildIntervention: watercoursesInterventionSummary,
      tradingRulesStatus: watercourseTradingRulesStatus(project),
      tradingRulesHref: project?.postIntervention
        ? projectPageHref(projectId, WATERCOURSES_TRADING_SUMMARY_PATH)
        : null,
      tradingRulesLinkText: pageText(
        'unit-type-summary',
        'viewWatercoursesTradingRules'
      )
    }
  ]
}

function buildProjectSummary(project, projectId) {
  const baselineUnits = project?.baseline?.units
  const postInterventionUnits = project?.postIntervention?.units
  const returnUrl = projectPageHref(projectId, PROJECT_SUMMARY_PATH)
  const uploadHref = uploadFileHref(projectId, returnUrl)
  const visibleUnitTypes = buildProjectUnitTypes(
    project,
    projectId,
    baselineUnits
  ).filter(({ visible }) => visible)

  return {
    projectName: project?.name ?? DEFAULT_PROJECT_NAME,
    uploadHref,
    actionRows: buildActionRows(project, projectId),
    metricDownloads: {
      xlsmHref: `/projects/${projectId}/metric.xlsm`,
      xlsxHref: `/projects/${projectId}/metric.xlsx`
    },
    navigationItems: buildUnitTypeNavigation(
      project,
      projectId,
      projectPageHref(projectId, PROJECT_SUMMARY_PATH)
    ),
    unitSummaries: visibleUnitTypes.map((unitType) =>
      buildUnitTypeSummary(
        unitType,
        postInterventionUnits,
        uploadHref,
        Boolean(project?.postIntervention)
      )
    ),
    siteDetails: buildSiteDetails(project)
  }
}

export const getController = {
  async handler(request, h) {
    const { id } = request.params
    const project = await fetchProjectOrThrow(request, id)

    if (!hasBaselineData(project)) {
      return h.redirect(uploadFileHref(id))
    }

    const summary = buildProjectSummary(project, id)

    return h.view('project-summary/index', {
      pageTitle: PAGE_HEADING,
      heading: PAGE_HEADING,
      ...summary
    })
  }
}

export { buildProjectSummary }
