// The rows of the project summary's Actions table that tell the user what is
// left to do: one for each habitat with an error saved against it, then one
// for each kind of incomplete habitat (BMD-1111), then one for orange flags to
// review (BMD-1202), then one for incomplete project details. The download
// row (BMD-1141) follows them in the template.

import { actionErrorText } from '../common/error-text/error-text.js'
import { collectAreaFeatures } from '../common/helpers/area-features.js'
import {
  compareFeatureRefs,
  detailsHref,
  featureRef
} from '../common/helpers/habitat-grid.js'
import { postInterventionHabitatErrors } from '../common/helpers/habitat-errors.js'
import { HABITAT_UPLOAD_TYPES } from '../common/helpers/habitat-upload-types.js'
import { countOrangeFlags } from '../common/helpers/orange-flags.js'
import {
  featureMatchesCategory,
  interventionTabId
} from '../common/helpers/intervention-tabs.js'
import {
  AREA_BASELINE_PATH,
  AREA_POST_INTERVENTION_PATH,
  FLAGS_PATH,
  HEDGEROWS_BASELINE_PATH,
  HEDGEROWS_HABITAT_KEY,
  HEDGEROWS_POST_INTERVENTION_PATH,
  PROJECT_SUMMARY_PATH,
  WATERCOURSES_BASELINE_PATH,
  WATERCOURSES_HABITAT_KEY,
  WATERCOURSES_POST_INTERVENTION_PATH,
  projectDetailsHref,
  projectPageHref
} from '../common/helpers/unit-type-navigation.js'
import {
  RETENTION_CREATED,
  RETENTION_ENHANCED
} from '../post-intervention-habitat-details/retention.js'
import { STATUS_INCOMPLETE } from '../common/helpers/habitat-status.js'
import { pageText } from '../common/page-content/page-content.js'

const BASELINE_PHASE = 'baseline'
const POST_INTERVENTION_PHASE = 'postIntervention'

// The words for each stage a habitat can be incomplete at, by the key its
// test id has.
const STAGE_WORDS = {
  baseline: pageText('project-summary', 'baseline'),
  enhanced: pageText('project-summary', 'enhanced'),
  created: pageText('project-summary', 'created')
}

function collectLinearFeatures(habitatKey) {
  return (project, phase) => project?.[phase]?.[habitatKey] ?? []
}

// In the order their rows are shown. `collect` reads the same features the
// linked page lists, so a row's count is the number of Incomplete tags there.
const UNIT_TYPES = [
  {
    key: 'area',
    habitat: pageText('project-summary', 'areaHabitat'),
    habitats: pageText('project-summary', 'areaHabitats'),
    collect: collectAreaFeatures,
    baselinePath: AREA_BASELINE_PATH,
    postInterventionPath: AREA_POST_INTERVENTION_PATH
  },
  {
    key: 'hedgerows',
    habitat: pageText('project-summary', 'hedgerowHabitat'),
    habitats: pageText('project-summary', 'hedgerows'),
    collect: collectLinearFeatures(HEDGEROWS_HABITAT_KEY),
    baselinePath: HEDGEROWS_BASELINE_PATH,
    postInterventionPath: HEDGEROWS_POST_INTERVENTION_PATH
  },
  {
    key: 'watercourses',
    habitat: pageText('project-summary', 'watercourseHabitat'),
    habitats: pageText('project-summary', 'watercourses'),
    collect: collectLinearFeatures(WATERCOURSES_HABITAT_KEY),
    baselinePath: WATERCOURSES_BASELINE_PATH,
    postInterventionPath: WATERCOURSES_POST_INTERVENTION_PATH
  }
]

// Enhanced before Created. A Retained habitat is never incomplete, so it has
// no row.
const INTERVENTION_TYPES = [RETENTION_ENHANCED, RETENTION_CREATED]

function isIncomplete(feature) {
  return feature?.status === STATUS_INCOMPLETE
}

/**
 * One habitat row, or null when there is nothing incomplete to act on.
 *
 * @param {object} options
 * @param {number} options.count incomplete habitats of this kind
 * @param {keyof typeof STAGE_WORDS} options.stage
 * @param {object} options.unitType one of UNIT_TYPES
 * @param {string} options.href the list the habitats are completed from
 */
function habitatRow({ count, stage, unitType, href }) {
  if (count === 0) {
    return null
  }
  const values = {
    count,
    stage: STAGE_WORDS[stage],
    habitat: unitType.habitat
  }
  return {
    description:
      count === 1
        ? pageText('project-summary', 'incompleteOne', values)
        : pageText('project-summary', 'incompleteSeveral', values),
    linkText: pageText('project-summary', 'incompleteLink', {
      stage: STAGE_WORDS[stage],
      habitats: unitType.habitats
    }),
    href,
    testId: `action-incomplete-${stage}-${unitType.key}`
  }
}

function baselineRows(project, projectId) {
  return UNIT_TYPES.map((unitType) =>
    habitatRow({
      count: unitType.collect(project, BASELINE_PHASE).filter(isIncomplete)
        .length,
      stage: 'baseline',
      unitType,
      href: projectPageHref(projectId, unitType.baselinePath)
    })
  )
}

function postInterventionRows(project, projectId) {
  return INTERVENTION_TYPES.flatMap((interventionType) =>
    UNIT_TYPES.map((unitType) =>
      habitatRow({
        count: unitType
          .collect(project, POST_INTERVENTION_PHASE)
          .filter(
            (feature) =>
              isIncomplete(feature) &&
              featureMatchesCategory(feature, interventionType)
          ).length,
        stage: interventionType.toLowerCase(),
        unitType,
        // The fragment opens the page on that intervention type's tab.
        href: `${projectPageHref(projectId, unitType.postInterventionPath)}#${interventionTabId(interventionType)}`
      })
    )
  )
}

/**
 * The flags row (BMD-1202), or null when nothing is flagged. The count is of
 * flags, not flagged habitats, and Retained habitats never have any.
 */
function flagsRow(project, projectId) {
  const count = countOrangeFlags(project)
  if (count === 0) {
    return null
  }
  return {
    description:
      count === 1
        ? pageText('project-summary', 'flagsOne', { count })
        : pageText('project-summary', 'flagsSeveral', { count }),
    linkText: pageText('project-summary', 'flagsLink'),
    href: projectPageHref(projectId, FLAGS_PATH),
    testId: 'action-flags'
  }
}

/** A field name as a test id writes it: enhancementUnitLoss as enhancement-unit-loss. */
function kebabCase(name) {
  return name.replaceAll(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)
}

/**
 * A row for each post-intervention habitat with an error saved against it,
 * by reference, ascending, as the habitat grids sort them. Each links to the
 * habitat's details page, which shows the error. The errors are as saved:
 * one a save has cleared has no row.
 */
function habitatErrorRows(project, projectId) {
  return postInterventionHabitatErrors(project)
    .sort((left, right) => compareFeatureRefs(left.feature, right.feature))
    .map(({ feature, field }) => ({
      ...actionErrorText(field, { ref: featureRef(feature) }),
      href: detailsHref(
        HABITAT_UPLOAD_TYPES.postIntervention.detailsRoute,
        feature.featureId,
        projectId
      ),
      testId: `action-error-${kebabCase(field)}`
    }))
}

function isBlank(value) {
  return typeof value !== 'string' || value.trim() === ''
}

/**
 * Whether any detail that final submission needs is missing: the project
 * name, who completed the survey and when, the applicant and the local
 * planning authority. The authority may be one chosen from the list (its
 * reference) or a name saved before the list existed. The planning
 * application's reference and type are optional, so are not looked at.
 */
function projectDetailsIncomplete(project) {
  const details = project?.details ?? {}
  const authorityMissing =
    isBlank(details.localPlanningAuthorityReference) &&
    isBlank(details.localPlanningAuthority)
  return (
    authorityMissing ||
    [
      project?.name,
      details.surveyCompleters,
      details.surveyCompletionDate,
      details.applicant
    ].some(isBlank)
  )
}

function projectDetailsRow(project, projectId) {
  if (!projectDetailsIncomplete(project)) {
    return null
  }
  return {
    description: pageText('project-summary', 'details'),
    linkText: pageText('project-summary', 'detailsLink'),
    // Save and Cancel on the details page come back to the summary.
    href: projectDetailsHref(
      projectId,
      projectPageHref(projectId, PROJECT_SUMMARY_PATH)
    ),
    testId: 'action-project-details'
  }
}

/**
 * The Actions table's rows for what the user still has to do, in the order
 * shown: habitats with an error saved against them, a row each, then
 * incomplete baseline habitats, incomplete post-intervention habitats
 * (Enhanced, then Created), orange flags to review, then incomplete project
 * details. Each incomplete habitat group runs area habitats, hedgerows,
 * watercourses. Nothing to do gives no row.
 *
 * @param {object} project the project document
 * @param {string} projectId
 * @returns {{ description: string, linkText: string, href: string, testId: string }[]}
 */
export function buildActionRows(project, projectId) {
  return [
    ...habitatErrorRows(project, projectId),
    ...baselineRows(project, projectId),
    ...postInterventionRows(project, projectId),
    flagsRow(project, projectId),
    projectDetailsRow(project, projectId)
  ].filter(Boolean)
}
