import {
  AREA_HABITATS_KEY,
  HEDGEROWS_KEY,
  WATERCOURSES_KEY
} from '../constants.js'
import { collectAreaFeatures } from './area-features.js'
import { hasPostInterventionData } from './project-state.js'

/**
 * Whether a unit type's trading summary page has anything to show, and so
 * whether the service links to it (BMD-1247).
 *
 * The trading summary groups baseline habitats by habitat type, so a habitat
 * with no habitat type chosen cannot be placed on it, whether it is Complete
 * or Incomplete. Each page also shows only the distinctiveness bands its
 * trading rules cover — Medium and Low for area habitats and watercourses,
 * and Medium, Low and Very low for hedgerows, which cascade down to Very low.
 * High and very high are outside every unit type's trading rules. A habitat
 * in any other band has no section to sit in, so it does not count.
 */

const MEDIUM = 'Medium'
const LOW = 'Low'
const VERY_LOW = 'V.Low'

const TRADED_DISTINCTIVENESS_BY_UNIT_TYPE = {
  [AREA_HABITATS_KEY]: new Set([MEDIUM, LOW]),
  [HEDGEROWS_KEY]: new Set([MEDIUM, LOW, VERY_LOW]),
  [WATERCOURSES_KEY]: new Set([MEDIUM, LOW])
}

const BASELINE_HABITATS_BY_UNIT_TYPE = {
  [AREA_HABITATS_KEY]: collectAreaFeatures,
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

  const tradedDistinctiveness = TRADED_DISTINCTIVENESS_BY_UNIT_TYPE[unitTypeKey]
  return baselineHabitats(project).some(
    (feature) =>
      hasHabitatType(feature) &&
      tradedDistinctiveness.has(feature.distinctiveness)
  )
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

export { hasTradingSummary, tradingRulesLink }
