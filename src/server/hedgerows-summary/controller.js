import { uploadFileHref } from '../common/helpers/upload-file-navigation.js'
import {
  hasBaselineData,
  hasPostInterventionOnlyHabitat,
  projectHasHabitatData
} from '../common/helpers/project-state.js'
import {
  HEDGEROWS_BASELINE_PATH,
  HEDGEROWS_HABITAT_KEY,
  HEDGEROWS_POST_INTERVENTION_PATH,
  HEDGEROWS_SUMMARY_PATH,
  HEDGEROWS_TRADING_SUMMARY_PATH,
  buildUnitTypeNavigation,
  projectPageHref
} from '../common/helpers/unit-type-navigation.js'
import { fetchProjectOrThrow } from '../common/helpers/fetch-project.js'
import {
  buildTargetsSummary,
  buildUnitSummary,
  hedgerowsBaselineAction,
  hedgerowsInterventionAction,
  isFiniteNumber,
  normaliseUnits
} from '../common/helpers/unit-summary.js'
import { hedgerowTradingRulesStatus } from '../common/helpers/trading-rules-status.js'
import { pageText } from '../common/page-content/page-content.js'
import { DEFAULT_PROJECT_NAME } from '../common/helpers/default-project-name.js'

const PAGE_HEADING = pageText('hedgerows-summary', 'heading')

const NO_POST_INTERVENTION_UNITS = 0

function buildHedgerowsSummary(project, projectId) {
  const baselineUnits = project?.baseline?.units
  const postInterventionUnits = project?.postIntervention?.units
  const returnUrl = `/projects/${projectId}/hedgerows-summary`
  const uploadHref = uploadFileHref(projectId, returnUrl)
  const postInterventionOnly = hasPostInterventionOnlyHabitat(
    project,
    'hedgerows'
  )

  const interventionSummary = project?.postIntervention
    ? {
        units: isFiniteNumber(postInterventionUnits?.hedgerowsTotal)
          ? postInterventionUnits.hedgerowsTotal
          : null,
        netUnitChange: postInterventionUnits?.hedgerowsNetUnitChange,
        netPercentageChange:
          postInterventionUnits?.hedgerowsNetUnitChangePercentage
      }
    : null

  const baselineHedgerowsUnits = normaliseUnits(baselineUnits?.hedgerowsTotal)
  const postInterventionHedgerowsUnits = interventionSummary
    ? interventionSummary.units
    : NO_POST_INTERVENTION_UNITS

  return {
    projectName: project?.name ?? DEFAULT_PROJECT_NAME,
    uploadHref,
    navigationItems: buildUnitTypeNavigation(
      project,
      projectId,
      projectPageHref(projectId, HEDGEROWS_SUMMARY_PATH)
    ),
    unitSummary: buildUnitSummary({
      unitType: 'hedgerows',
      baselineUnits: baselineHedgerowsUnits,
      uploadHref,
      intervention: interventionSummary,
      postInterventionOnly,
      baselineAction: hedgerowsBaselineAction(
        projectPageHref(projectId, HEDGEROWS_BASELINE_PATH)
      ),
      interventionAction: hedgerowsInterventionAction(
        projectPageHref(projectId, HEDGEROWS_POST_INTERVENTION_PATH)
      ),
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
    }),
    targetsSummary: buildTargetsSummary({
      baselineUnits: baselineHedgerowsUnits,
      postInterventionUnits: postInterventionHedgerowsUnits,
      postInterventionOnly
    })
  }
}

export const getController = {
  async handler(request, h) {
    const { id } = request.params
    const project = await fetchProjectOrThrow(request, id)

    if (!hasBaselineData(project)) {
      return h.redirect(`/projects/${id}/project-summary`)
    }

    const summary = buildHedgerowsSummary(project, id)

    return h.view('hedgerows-summary/index', {
      pageTitle: PAGE_HEADING,
      heading: PAGE_HEADING,
      ...summary
    })
  }
}

export { buildHedgerowsSummary }
