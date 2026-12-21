import { uploadFileHref } from '../common/helpers/upload-file-navigation.js'
import { hasBaselineData } from '../common/helpers/project-state.js'
import {
  AREA_HABITATS_TEXT,
  AREA_POST_INTERVENTION_PATH,
  AREA_SUMMARY_PATH,
  AREA_TRADING_SUMMARY_PATH,
  buildUnitTypeNavigation,
  projectPageHref
} from '../common/helpers/unit-type-navigation.js'
import { fetchProjectOrThrow } from '../common/helpers/fetch-project.js'
import {
  areaBaselineAction,
  areaInterventionAction,
  areaInterventionSummary,
  areaUnits,
  buildTargetsSummary,
  buildUnitSummary
} from '../common/helpers/unit-summary.js'
import { areaTradingRulesStatus } from '../common/helpers/trading-rules-status.js'
import {
  AREA_HABITATS_KEY,
  tradingRulesLink
} from '../common/helpers/trading-summary-availability.js'
import { DEFAULT_PROJECT_NAME } from '../common/constants.js'

const NO_POST_INTERVENTION_UNITS = 0

function buildAreaSummary(project, projectId) {
  const baselineUnits = project?.baseline?.units
  const postInterventionUnits = project?.postIntervention?.units
  const returnUrl = `/projects/${projectId}/area-summary`
  const uploadHref = uploadFileHref(projectId, returnUrl)

  const interventionSummary = project?.postIntervention
    ? areaInterventionSummary(postInterventionUnits)
    : null

  const baselineAreaUnits = areaUnits(baselineUnits)
  const postInterventionAreaUnits = interventionSummary
    ? interventionSummary.units
    : NO_POST_INTERVENTION_UNITS

  return {
    projectName: project?.name ?? DEFAULT_PROJECT_NAME,
    uploadHref,
    navigationItems: buildUnitTypeNavigation(
      project,
      projectId,
      projectPageHref(projectId, AREA_SUMMARY_PATH)
    ),
    unitSummary: buildUnitSummary({
      label: AREA_HABITATS_TEXT,
      baselineUnits: baselineAreaUnits,
      uploadHref,
      intervention: interventionSummary,
      baselineAction: areaBaselineAction(
        `/projects/${projectId}/area-baseline`
      ),
      interventionAction: areaInterventionAction(
        projectPageHref(projectId, AREA_POST_INTERVENTION_PATH)
      ),
      tradingRulesStatus: areaTradingRulesStatus(project),
      ...tradingRulesLink(
        project,
        AREA_HABITATS_KEY,
        projectPageHref(projectId, AREA_TRADING_SUMMARY_PATH)
      )
    }),
    targetsSummary: buildTargetsSummary({
      baselineUnits: baselineAreaUnits,
      postInterventionUnits: postInterventionAreaUnits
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

    const summary = buildAreaSummary(project, id)

    return h.view('area-summary/index', {
      pageTitle: AREA_HABITATS_TEXT,
      heading: AREA_HABITATS_TEXT,
      ...summary
    })
  }
}

export { buildAreaSummary }
