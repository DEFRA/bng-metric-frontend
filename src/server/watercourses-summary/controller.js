import { uploadFileHref } from '../common/helpers/upload-file-navigation.js'
import {
  hasBaselineData,
  hasPostInterventionOnlyHabitat,
  projectHasHabitatData
} from '../common/helpers/project-state.js'
import {
  WATERCOURSES_BASELINE_PATH,
  WATERCOURSES_HABITAT_KEY,
  WATERCOURSES_POST_INTERVENTION_PATH,
  WATERCOURSES_SUMMARY_PATH,
  WATERCOURSES_TRADING_SUMMARY_PATH,
  buildUnitTypeNavigation,
  projectPageHref
} from '../common/helpers/unit-type-navigation.js'
import { fetchProjectOrThrow } from '../common/helpers/fetch-project.js'
import {
  buildTargetsSummary,
  buildUnitSummary,
  watercoursesBaselineAction,
  watercoursesInterventionAction,
  isFiniteNumber,
  normaliseUnits
} from '../common/helpers/unit-summary.js'
import { watercourseTradingRulesStatus } from '../common/helpers/trading-rules-status.js'
import { pageText } from '../common/page-content/page-content.js'
import { DEFAULT_PROJECT_NAME } from '../common/helpers/default-project-name.js'

const PAGE_HEADING = pageText('watercourses-summary', 'heading')

const NO_POST_INTERVENTION_UNITS = 0

function buildWatercoursesSummary(project, projectId) {
  const baselineUnits = project?.baseline?.units
  const postInterventionUnits = project?.postIntervention?.units
  const returnUrl = `/projects/${projectId}/watercourses-summary`
  const uploadHref = uploadFileHref(projectId, returnUrl)
  const postInterventionOnly = hasPostInterventionOnlyHabitat(
    project,
    WATERCOURSES_HABITAT_KEY
  )

  const interventionSummary = project?.postIntervention
    ? {
        units: isFiniteNumber(postInterventionUnits?.watercoursesTotal)
          ? postInterventionUnits.watercoursesTotal
          : null,
        netUnitChange: postInterventionUnits?.watercoursesNetUnitChange,
        netPercentageChange:
          postInterventionUnits?.watercoursesNetUnitChangePercentage
      }
    : null

  const baselineWatercoursesUnits = normaliseUnits(
    baselineUnits?.watercoursesTotal
  )
  const postInterventionWatercoursesUnits = interventionSummary
    ? interventionSummary.units
    : NO_POST_INTERVENTION_UNITS

  return {
    projectName: project?.name ?? DEFAULT_PROJECT_NAME,
    uploadHref,
    navigationItems: buildUnitTypeNavigation(
      project,
      projectId,
      projectPageHref(projectId, WATERCOURSES_SUMMARY_PATH)
    ),
    unitSummary: buildUnitSummary({
      unitType: 'watercourses',
      baselineUnits: baselineWatercoursesUnits,
      uploadHref,
      intervention: interventionSummary,
      postInterventionOnly,
      baselineAction: watercoursesBaselineAction(
        projectPageHref(projectId, WATERCOURSES_BASELINE_PATH)
      ),
      interventionAction: watercoursesInterventionAction(
        projectPageHref(projectId, WATERCOURSES_POST_INTERVENTION_PATH)
      ),
      tradingRulesStatus: watercourseTradingRulesStatus(project),
      tradingRulesHref:
        project?.postIntervention &&
        projectHasHabitatData(project, WATERCOURSES_HABITAT_KEY)
          ? projectPageHref(projectId, WATERCOURSES_TRADING_SUMMARY_PATH)
          : null,
      tradingRulesLinkText: pageText(
        'unit-type-summary',
        'viewWatercoursesTradingRules'
      )
    }),
    targetsSummary: buildTargetsSummary({
      baselineUnits: baselineWatercoursesUnits,
      postInterventionUnits: postInterventionWatercoursesUnits,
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

    const summary = buildWatercoursesSummary(project, id)

    return h.view('watercourses-summary/index', {
      pageTitle: PAGE_HEADING,
      heading: PAGE_HEADING,
      ...summary
    })
  }
}

export { buildWatercoursesSummary }
