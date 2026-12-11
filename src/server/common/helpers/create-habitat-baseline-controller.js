import { uploadFileHref } from './upload-file-navigation.js'
import { hasBaselineData, projectHasHabitatData } from './project-state.js'
import {
  buildUnitTypeNavigation,
  projectPageHref
} from './unit-type-navigation.js'
import { fetchProjectOrThrow } from './fetch-project.js'
import { buildUnitSummary } from './unit-summary.js'
import { buildBaselineHabitatGrid } from './baseline-habitat-grid.js'
import { displayedOutcome } from './baseline-outcome-display.js'
import { sortHabitatFeatures } from './habitat-grid.js'
import { DEFAULT_PROJECT_NAME } from '../constants.js'

/**
 * Look up what the post-intervention habitats retain, enhance and lose of a
 * baseline feature (BMD-1206), by its featureId, as the Metric download
 * shows it (displayedOutcome). A project with no post-intervention habitats,
 * or a legacy upload, has none.
 *
 * @param {object} project
 * @returns {(feature: object) => object|undefined}
 */
function baselineOutcomeLookup(project) {
  const byFeatureId = new Map(
    (project?.postIntervention?.baselineOutcomes ?? []).map((outcome) => [
      outcome.featureId,
      displayedOutcome(project, outcome)
    ])
  )
  return (feature) => byFeatureId.get(feature.featureId)
}

function buildHabitatBaseline(project, projectId, config) {
  const returnUrl = projectPageHref(projectId, config.path)
  const uploadHref = uploadFileHref(projectId, returnUrl)
  const features = sortHabitatFeatures(config.collectFeatures(project))
  const intervention = project?.postIntervention
    ? config.buildIntervention(project.postIntervention.units)
    : null

  return {
    projectName: project?.name ?? DEFAULT_PROJECT_NAME,
    heading: config.pageHeading,
    resultsHeading: config.resultsHeading,
    detailsHeading: config.detailsHeading,
    detailsRegionLabel: config.detailsHeading,
    uploadHref,
    navigationItems: buildUnitTypeNavigation(
      project,
      projectId,
      projectPageHref(projectId, config.path)
    ),
    unitSummary: buildUnitSummary({
      label: config.label,
      baselineUnits: config.baselineUnits(project),
      uploadHref,
      intervention,
      baselineAction: null,
      interventionAction: config.interventionAction?.(projectId),
      tradingRulesStatus: config.tradingRulesStatus?.(project) ?? null,
      tradingRulesHref:
        config.tradingSummaryPath &&
        project?.postIntervention &&
        (!config.tradingSummaryHabitatKey ||
          projectHasHabitatData(project, config.tradingSummaryHabitatKey))
          ? projectPageHref(projectId, config.tradingSummaryPath)
          : null,
      tradingRulesLinkText: config.tradingRulesLinkText
    }),
    ...buildBaselineHabitatGrid({
      features,
      projectId,
      readSize: config.readSize,
      formatSize: config.formatSize,
      formatSizeTotal: config.formatSizeTotal,
      extraColumns: config.extraColumns,
      outcomeFor: baselineOutcomeLookup(project),
      returnUrl
    })
  }
}

function createHabitatBaselineController(config) {
  return {
    async handler(request, h) {
      const { id } = request.params
      const project = await fetchProjectOrThrow(request, id)

      if (hasBaselineData(project)) {
        const viewModel = buildHabitatBaseline(project, id, config)

        return h.view('common/templates/habitat-baseline-page', {
          pageTitle: config.pageHeading,
          ...viewModel
        })
      }

      return h.redirect(`/projects/${id}/project-summary`)
    }
  }
}

export { buildHabitatBaseline, createHabitatBaselineController }
