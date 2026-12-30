import { uploadFileHref } from './upload-file-navigation.js'
import { hasBaselineData, projectHasHabitatData } from './project-state.js'
import {
  buildUnitTypeNavigation,
  projectPageHref
} from './unit-type-navigation.js'
import { fetchProjectOrThrow } from './fetch-project.js'
import { buildUnitSummary } from './unit-summary.js'
import {
  INTERVENTION_TAB_ORDER,
  featureMatchesCategory,
  visibleInterventionTabs
} from './intervention-tabs.js'
import { sortHabitatFeatures } from './habitat-grid.js'
import { buildPostInterventionHabitatGrid } from './post-intervention-habitat-grid.js'
import {
  NO_COLUMN_CHOICES,
  saveColumnChoice,
  takeColumnChoices,
  withColumnChoices
} from './table-columns.js'
import { statusCodes } from '../constants.js'
import { pageTextOf } from '../page-content/page-content.js'
import { DEFAULT_PROJECT_NAME } from './default-project-name.js'

const habitatTableText = pageTextOf('habitat-table')

const INTERVENTION_TABS_TITLE = habitatTableText('interventionType')
// Each tab's words, by its id. Its `label` is the saved intervention type.
const TAB_LABELS = {
  retained: habitatTableText('retained'),
  enhanced: habitatTableText('enhanced'),
  created: habitatTableText('created')
}
const BASELINE_PHASE = 'baseline'
const POST_INTERVENTION_PHASE = 'postIntervention'

function resolveCollectFeatures(config) {
  return (
    config.collectFeatures ??
    ((project, phase) => project?.[phase]?.[config.habitatKey] ?? [])
  )
}

/** A tab's table, named apart from the other tabs' and pages' tables. */
function tabTableId(config, tab) {
  return `${config.path}-${tab.id}`
}

/** A tab's grid with every column, before any is hidden. */
function buildTabGrid(tab, features, projectId, config) {
  return buildPostInterventionHabitatGrid({
    features,
    projectId,
    interventionType: tab.label,
    readSize: config.readSize,
    formatSize: config.formatSize,
    formatSizeTotal: config.formatSizeTotal,
    leadingExtraColumns: config.buildLeadingExtraColumns?.(tab.label) ?? [],
    extraColumns: config.buildExtraColumns?.(tab.label) ?? [],
    returnUrl: projectPageHref(projectId, config.path)
  })
}

function buildTabPanel(tab, features, projectId, config, columnChoices) {
  const heading = config.tabHeadings[tab.id]
  const tabFeatures = sortHabitatFeatures(
    features.filter((feature) => featureMatchesCategory(feature, tab.label))
  )

  return {
    id: tab.id,
    label: TAB_LABELS[tab.id],
    heading,
    detailsRegionLabel: heading,
    ...withColumnChoices(buildTabGrid(tab, tabFeatures, projectId, config), {
      tableId: tabTableId(config, tab),
      action: projectPageHref(projectId, config.path),
      choices: columnChoices
    })
  }
}

function tabById(panels, id) {
  return panels.find((panel) => panel.id === id) ?? null
}

function tradingRulesHref(project, projectId, config) {
  if (!project?.postIntervention || !config.tradingSummaryPath) {
    return null
  }

  if (
    config.tradingSummaryHabitatKey &&
    !projectHasHabitatData(project, config.tradingSummaryHabitatKey)
  ) {
    return null
  }

  return projectPageHref(projectId, config.tradingSummaryPath)
}

function buildHabitatPostIntervention(
  project,
  projectId,
  config,
  columnChoices = NO_COLUMN_CHOICES
) {
  const pageHref = projectPageHref(projectId, config.path)
  const uploadHref = uploadFileHref(projectId, pageHref)
  const collectFeatures = resolveCollectFeatures(config)
  const postInterventionOnly =
    collectFeatures(project, BASELINE_PHASE).length === 0 &&
    collectFeatures(project, POST_INTERVENTION_PHASE).length > 0
  const intervention = project?.postIntervention
    ? config.buildIntervention(project.postIntervention.units)
    : null
  const features = collectFeatures(project, POST_INTERVENTION_PHASE)
  const interventionTabPanels = visibleInterventionTabs(features).map((tab) =>
    buildTabPanel(tab, features, projectId, config, columnChoices)
  )

  return {
    projectName: project?.name ?? DEFAULT_PROJECT_NAME,
    heading: config.pageHeading,
    resultsHeading: config.resultsHeading,
    detailsHeading: config.detailsHeading,
    interventionTabsTitle: INTERVENTION_TABS_TITLE,
    uploadHref,
    navigationItems: buildUnitTypeNavigation(project, projectId, pageHref),
    unitSummary: buildUnitSummary({
      unitType: config.unitType,
      baselineUnits: config.baselineUnits(project),
      uploadHref,
      intervention,
      postInterventionOnly,
      baselineAction: config.baselineAction(projectId),
      interventionAction: null,
      tradingRulesStatus: config.tradingRulesStatus?.(project) ?? null,
      tradingRulesHref: tradingRulesHref(project, projectId, config),
      tradingRulesLinkText: config.tradingRulesLinkText
    }),
    retainedTab: tabById(interventionTabPanels, 'retained'),
    enhancedTab: tabById(interventionTabPanels, 'enhanced'),
    createdTab: tabById(interventionTabPanels, 'created')
  }
}

function createHabitatPostInterventionController(config) {
  return {
    async handler(request, h) {
      const { id } = request.params
      const project = await fetchProjectOrThrow(request, id)

      if (hasBaselineData(project)) {
        const displayProject = config.prepareProjectForDisplay
          ? await config.prepareProjectForDisplay(project)
          : project
        const viewModel = buildHabitatPostIntervention(
          displayProject,
          id,
          config,
          takeColumnChoices(request, id)
        )

        return h.view('common/templates/habitat-post-intervention-page', {
          pageTitle: config.pageHeading,
          ...viewModel
        })
      }

      return h.redirect(`/projects/${id}/project-summary`)
    }
  }
}

/**
 * Saves a change to the columns one tab's table shows (BMD-1253), then returns
 * to that tab. The other tabs keep their own columns. Only for a project the
 * user can open, so the session holds choices for those projects alone.
 */
function createHabitatPostInterventionColumnsController(config) {
  return {
    async handler(request, h) {
      const { id } = request.params
      const tab = INTERVENTION_TAB_ORDER.find(
        (candidate) => tabTableId(config, candidate) === request.payload.table
      )
      if (!tab) {
        return h.response().code(statusCodes.badRequest)
      }
      await fetchProjectOrThrow(request, id)
      saveColumnChoice(request, {
        projectId: id,
        tableId: tabTableId(config, tab),
        grid: buildTabGrid(tab, [], id, config)
      })
      return h.redirect(`${projectPageHref(id, config.path)}#${tab.id}`)
    }
  }
}

export {
  buildHabitatPostIntervention,
  createHabitatPostInterventionColumnsController,
  createHabitatPostInterventionController
}
