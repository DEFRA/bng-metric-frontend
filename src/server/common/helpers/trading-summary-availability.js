import { collectAreaFeatures } from './area-features.js'
import { hasPostInterventionData } from './project-state.js'

/**
 * Whether a unit type's trading summary page has anything to show, and so
 * whether the service links to it (BMD-1247).
 *
 * The trading summary groups baseline habitats by habitat type, so a habitat
 * with no habitat type chosen cannot be placed on it, whether it is Complete
 * or Incomplete. Very low distinctiveness area habitats fall outside the area
 * trading rules, so they do not count for area habitats either.
 */

const AREA_HABITATS_KEY = 'areaHabitats'
const HEDGEROWS_KEY = 'hedgerows'
const WATERCOURSES_KEY = 'watercourses'
const VERY_LOW_DISTINCTIVENESS = 'V.Low'

const BASELINE_HABITATS_BY_UNIT_TYPE = {
  [AREA_HABITATS_KEY]: (project) =>
    collectAreaFeatures(project).filter(
      (feature) => feature.distinctiveness !== VERY_LOW_DISTINCTIVENESS
    ),
  [HEDGEROWS_KEY]: (project) => project?.baseline?.[HEDGEROWS_KEY] ?? [],
  [WATERCOURSES_KEY]: (project) => project?.baseline?.[WATERCOURSES_KEY] ?? []
}

function hasHabitatType(feature) {
  return Boolean(feature?.type)
}

/**
 * @param {object | null | undefined} project
 * @param {'areaHabitats' | 'hedgerows' | 'watercourses'} unitTypeKey
 * @returns {boolean}
 */
function hasTradingSummary(project, unitTypeKey) {
  if (!hasPostInterventionData(project)) {
    return false
  }

  const baselineHabitats = BASELINE_HABITATS_BY_UNIT_TYPE[unitTypeKey]
  if (!baselineHabitats) {
    return false
  }

  return baselineHabitats(project).some(hasHabitatType)
}

/**
 * What a Trading Rules tile shows about its link. Before a post-intervention
 * file is uploaded the tile keeps its unlinked "View trading rules" text, so
 * neither a link nor "Not applicable" is given. After one, the tile links to
 * the trading summary when it has something to show, and otherwise says
 * "Not applicable".
 *
 * @param {object | null | undefined} project
 * @param {'areaHabitats' | 'hedgerows' | 'watercourses'} unitTypeKey
 * @param {string} tradingSummaryHref
 * @returns {{ tradingRulesHref: string | null, tradingRulesNotApplicable: boolean }}
 */
function tradingRulesLink(project, unitTypeKey, tradingSummaryHref) {
  if (hasTradingSummary(project, unitTypeKey)) {
    return {
      tradingRulesHref: tradingSummaryHref,
      tradingRulesNotApplicable: false
    }
  }

  return {
    tradingRulesHref: null,
    tradingRulesNotApplicable: hasPostInterventionData(project)
  }
}

export {
  AREA_HABITATS_KEY,
  HEDGEROWS_KEY,
  WATERCOURSES_KEY,
  hasTradingSummary,
  tradingRulesLink
}
