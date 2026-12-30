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
import {
  NO_COLUMN_CHOICES,
  saveColumnChoice,
  takeColumnChoices,
  withColumnChoices
} from './table-columns.js'
import { statusCodes } from '../constants.js'
import { DEFAULT_PROJECT_NAME } from './default-project-name.js'

// The table's id on the page, which a change to its columns returns to.
const TABLE_SECTION_ID = 'habitat-details'

/**
 * Look up what the post-intervention habitats retain, enhance and lose of a
 * baseline feature (BMD-1206), by its featureId, as the Metric download
 * shows it (displayedOutcome). A project with no post-intervention habitats
 * has none.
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

/** The page's grid with every column, before any is hidden. */
function buildGrid(config, { features, projectId, outcomeFor }) {
  return buildBaselineHabitatGrid({
    features,
    projectId,
    readSize: config.readSize,
    formatSize: config.formatSize,
    formatSizeTotal: config.formatSizeTotal,
    extraColumns: config.extraColumns,
    outcomeFor,
    returnUrl: projectPageHref(projectId, config.path)
  })
}

function buildHabitatBaseline(
  project,
  projectId,
  config,
  columnChoices = NO_COLUMN_CHOICES
) {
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
      unitType: config.unitType,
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
    tableSectionId: TABLE_SECTION_ID,
    ...withColumnChoices(
      buildGrid(config, {
        features,
        projectId,
        outcomeFor: baselineOutcomeLookup(project)
      }),
      { tableId: config.path, action: returnUrl, choices: columnChoices }
    )
  }
}

function createHabitatBaselineController(config) {
  return {
    async handler(request, h) {
      const { id } = request.params
      const project = await fetchProjectOrThrow(request, id)

      if (hasBaselineData(project)) {
        const viewModel = buildHabitatBaseline(
          project,
          id,
          config,
          takeColumnChoices(request, id)
        )

        return h.view('common/templates/habitat-baseline-page', {
          pageTitle: config.pageHeading,
          ...viewModel
        })
      }

      return h.redirect(`/projects/${id}/project-summary`)
    }
  }
}

/**
 * Saves a change to the columns the page's table shows (BMD-1253), then
 * returns to the table. Only for a project the user can open, so the session
 * holds choices for those projects alone.
 */
function createHabitatBaselineColumnsController(config) {
  return {
    async handler(request, h) {
      const { id } = request.params
      if (request.payload.table !== config.path) {
        return h.response().code(statusCodes.badRequest)
      }
      await fetchProjectOrThrow(request, id)
      saveColumnChoice(request, {
        projectId: id,
        tableId: config.path,
        grid: buildGrid(config, { features: [], projectId: id })
      })
      return h.redirect(
        `${projectPageHref(id, config.path)}#${TABLE_SECTION_ID}`
      )
    }
  }
}

export {
  buildHabitatBaseline,
  createHabitatBaselineColumnsController,
  createHabitatBaselineController
}
