import { countOrangeFlags } from './orange-flags.js'
import {
  hasBaselineData,
  hasHabitatData,
  projectHasHabitatData
} from './project-state.js'
import { isSafeRelativePath } from './safe-relative-path.js'
import {
  AREA_HABITATS_KEY,
  hasTradingSummary
} from './trading-summary-availability.js'

const SUMMARY_TEXT = 'Summary'
const AREA_HABITATS_TEXT = 'Area habitats'
const BASELINE_TEXT = 'Baseline'
const POST_INTERVENTION_TEXT = 'Post intervention'
const TRADING_RULES_TEXT = 'Trading rules'
const HEDGEROWS_TEXT = 'Hedgerows'
const WATERCOURSES_TEXT = 'Watercourses'
const FLAGS_TEXT = 'Flags'
const PROJECT_DETAILS_TEXT = 'Project details'
const HEDGEROWS_HABITAT_KEY = 'hedgerows'
const WATERCOURSES_HABITAT_KEY = 'watercourses'

const PROJECT_SUMMARY_PATH = 'project-summary'
const AREA_SUMMARY_PATH = 'area-summary'
const AREA_BASELINE_PATH = 'area-baseline'
const AREA_POST_INTERVENTION_PATH = 'area-post-intervention'
const AREA_TRADING_SUMMARY_PATH = 'area-trading-summary'
const HEDGEROWS_SUMMARY_PATH = 'hedgerows-summary'
const HEDGEROWS_BASELINE_PATH = 'hedgerows-baseline'
const HEDGEROWS_POST_INTERVENTION_PATH = 'hedgerows-post-intervention'
const HEDGEROWS_TRADING_SUMMARY_PATH = 'hedgerows-trading-summary'
const WATERCOURSES_SUMMARY_PATH = 'watercourses-summary'
const FLAGS_PATH = 'flags'
const WATERCOURSES_BASELINE_PATH = 'watercourses-baseline-summary'
const WATERCOURSES_POST_INTERVENTION_PATH = 'watercourses-post-intervention'
const WATERCOURSES_TRADING_SUMMARY_PATH = 'watercourses-trading-summary'

const OPTIONAL_UNIT_TYPES = [
  {
    habitatKey: HEDGEROWS_HABITAT_KEY,
    text: HEDGEROWS_TEXT,
    summaryPath: HEDGEROWS_SUMMARY_PATH,
    baselinePath: HEDGEROWS_BASELINE_PATH,
    postInterventionPath: HEDGEROWS_POST_INTERVENTION_PATH,
    postInterventionRequiresUpload: true,
    tradingSummaryPath: HEDGEROWS_TRADING_SUMMARY_PATH,
    tradingSummaryUnitType: HEDGEROWS_HABITAT_KEY
  },
  {
    habitatKey: WATERCOURSES_HABITAT_KEY,
    text: WATERCOURSES_TEXT,
    summaryPath: WATERCOURSES_SUMMARY_PATH,
    baselinePath: WATERCOURSES_BASELINE_PATH,
    postInterventionPath: WATERCOURSES_POST_INTERVENTION_PATH,
    tradingSummaryPath: WATERCOURSES_TRADING_SUMMARY_PATH,
    tradingSummaryUnitType: WATERCOURSES_HABITAT_KEY
  }
]

function projectPageHref(projectId, path) {
  return `/projects/${projectId}/${path}`
}

// The project details page is outside /projects/{id}/, as it was before
// the navigation linked to it.
function projectDetailsPath(projectId) {
  return `/project-details/${projectId}`
}

/**
 * The project details page, which returns to `returnUrl` on save or cancel
 * (BMD-849): the page its link was followed from.
 */
function projectDetailsHref(projectId, returnUrl) {
  if (!isSafeRelativePath(returnUrl)) {
    return projectDetailsPath(projectId)
  }
  const params = new URLSearchParams({ returnUrl })
  return `${projectDetailsPath(projectId)}?${params.toString()}`
}

function markCurrent(item, currentHref) {
  if (item.href === currentHref) {
    item.current = true
    delete item.href
    return
  }

  if (item.children) {
    for (const child of item.children) {
      markCurrent(child, currentHref)
    }
  }
}

function sectionHrefs(projectId, itemHref, unitType) {
  const hrefs = [itemHref, projectPageHref(projectId, unitType.baselinePath)]

  if (unitType.postInterventionPath) {
    hrefs.push(projectPageHref(projectId, unitType.postInterventionPath))
  }

  if (unitType.tradingSummaryPath) {
    hrefs.push(projectPageHref(projectId, unitType.tradingSummaryPath))
  }

  return hrefs
}

function buildSectionChildren(project, projectId, unitType) {
  const children = []
  const includeBaseline =
    project?.baseline &&
    (!unitType.habitatKey ||
      hasHabitatData(project.baseline, unitType.habitatKey))

  if (includeBaseline) {
    children.push({
      text: BASELINE_TEXT,
      href: projectPageHref(projectId, unitType.baselinePath)
    })
  }

  if (unitType.postInterventionPath && project?.postIntervention) {
    children.push({
      text: POST_INTERVENTION_TEXT,
      href: projectPageHref(projectId, unitType.postInterventionPath)
    })
  }

  // Only where the trading summary has a habitat to group (BMD-1247).
  if (hasTradingSummary(project, unitType.tradingSummaryUnitType)) {
    children.push({
      text: TRADING_RULES_TEXT,
      href: projectPageHref(projectId, unitType.tradingSummaryPath)
    })
  }

  return children
}

function withSectionChildren(item, project, projectId, unitType, currentHref) {
  if (sectionHrefs(projectId, item.href, unitType).includes(currentHref)) {
    return {
      ...item,
      children: buildSectionChildren(project, projectId, unitType)
    }
  }

  return item
}

function buildUnitTypeNavigation(project, projectId, currentHref) {
  const items = [
    {
      text: SUMMARY_TEXT,
      href: projectPageHref(projectId, PROJECT_SUMMARY_PATH)
    }
  ]

  // Flags is linked only while there is a flag to see, counted as the
  // summary's Actions row counts them, so the two always agree. On the Flags
  // page itself it stays, as the current item, even after an upload from
  // there leaves no flags. A project whose flags were never worked out has
  // none to see, so it gets no link; the page's upload-again message is for
  // anyone who lands there. The page redirects away without a baseline, so a
  // flagged post-intervention habitat alone is not enough.
  const flagsHref = projectPageHref(projectId, FLAGS_PATH)
  if (
    (hasBaselineData(project) && countOrangeFlags(project) > 0) ||
    currentHref === flagsHref
  ) {
    items.push({ text: FLAGS_TEXT, href: flagsHref })
  }

  if (project?.baseline || project?.postIntervention) {
    items.push(
      withSectionChildren(
        {
          text: AREA_HABITATS_TEXT,
          href: projectPageHref(projectId, AREA_SUMMARY_PATH)
        },
        project,
        projectId,
        {
          baselinePath: AREA_BASELINE_PATH,
          postInterventionPath: AREA_POST_INTERVENTION_PATH,
          tradingSummaryPath: AREA_TRADING_SUMMARY_PATH,
          tradingSummaryUnitType: AREA_HABITATS_KEY
        },
        currentHref
      )
    )
  }

  for (const unitType of OPTIONAL_UNIT_TYPES) {
    if (projectHasHabitatData(project, unitType.habitatKey)) {
      items.push(
        withSectionChildren(
          {
            text: unitType.text,
            href: projectPageHref(projectId, unitType.summaryPath)
          },
          project,
          projectId,
          unitType,
          currentHref
        )
      )
    }
  }

  const projectDetailsItem = {
    text: PROJECT_DETAILS_TEXT,
    href: projectDetailsPath(projectId)
  }

  // Not conditional on any habitat type: the details belong to the project.
  // It stays last. BMD-1141 took the Reports page out: the metric spreadsheet
  // is downloaded from the summary's Actions table.
  items.push(projectDetailsItem)

  for (const item of items) {
    markCurrent(item, currentHref)
  }

  // Marked current by its path alone; once it is not the current page, its
  // link carries the page to come back to.
  if (projectDetailsItem.href) {
    projectDetailsItem.href = projectDetailsHref(projectId, currentHref)
  }

  return items
}

export {
  AREA_BASELINE_PATH,
  AREA_HABITATS_TEXT,
  AREA_POST_INTERVENTION_PATH,
  AREA_SUMMARY_PATH,
  AREA_TRADING_SUMMARY_PATH,
  BASELINE_TEXT,
  FLAGS_PATH,
  FLAGS_TEXT,
  HEDGEROWS_BASELINE_PATH,
  HEDGEROWS_HABITAT_KEY,
  HEDGEROWS_POST_INTERVENTION_PATH,
  HEDGEROWS_SUMMARY_PATH,
  HEDGEROWS_TRADING_SUMMARY_PATH,
  HEDGEROWS_TEXT,
  POST_INTERVENTION_TEXT,
  PROJECT_DETAILS_TEXT,
  PROJECT_SUMMARY_PATH,
  SUMMARY_TEXT,
  WATERCOURSES_BASELINE_PATH,
  WATERCOURSES_POST_INTERVENTION_PATH,
  WATERCOURSES_HABITAT_KEY,
  WATERCOURSES_SUMMARY_PATH,
  WATERCOURSES_TEXT,
  WATERCOURSES_TRADING_SUMMARY_PATH,
  buildUnitTypeNavigation,
  projectDetailsHref,
  projectDetailsPath,
  projectPageHref
}
