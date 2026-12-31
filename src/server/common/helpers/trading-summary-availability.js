import {
  AREA_HABITATS_KEY,
  HEDGEROWS_KEY,
  LOW_DISTINCTIVENESS,
  MEDIUM_DISTINCTIVENESS,
  VERY_LOW_DISTINCTIVENESS,
  WATERCOURSES_KEY
} from '../constants.js'
import {
  hasPostInterventionData,
  projectHasHabitatData
} from './project-state.js'

/**
 * Whether a unit type's trading summary page has anything to show, and so
 * whether the service links to it (BMD-1247).
 *
 * The page lists the habitat types in the trading-rules figures the backend
 * saves on the post-intervention document. Those come from baseline and
 * post-intervention habitats alike, so a habitat type that only the
 * post-intervention file creates gets a section too. This reads the same list
 * the page reads, keeping only the bands the page has a section for: Medium
 * and Low for area habitats and watercourses, and Medium, Low and Very low for
 * hedgerows, which cascade down to Very low. Figures that list nothing in
 * those bands leave the page empty.
 *
 * With a post-intervention file uploaded but no figures saved, the service
 * cannot tell whether there is anything to show. Unknown is not empty, so
 * it links to the page, which says the figures are unavailable — as long as the project has any hedgerows or watercourses
 * for those unit types, as before.
 */

const TRADING_SUMMARY_HABITATS = {
  [AREA_HABITATS_KEY]: {
    listKey: 'habitatTypes',
    bands: new Set([MEDIUM_DISTINCTIVENESS, LOW_DISTINCTIVENESS])
  },
  [HEDGEROWS_KEY]: {
    listKey: 'habitatTypes',
    habitatKey: HEDGEROWS_KEY,
    bands: new Set([
      MEDIUM_DISTINCTIVENESS,
      LOW_DISTINCTIVENESS,
      VERY_LOW_DISTINCTIVENESS
    ])
  },
  [WATERCOURSES_KEY]: {
    listKey: 'habitats',
    habitatKey: WATERCOURSES_KEY,
    bands: new Set([MEDIUM_DISTINCTIVENESS, LOW_DISTINCTIVENESS])
  }
}

/**
 * @param {object | null | undefined} project
 * @param {'areaHabitats' | 'hedgerows' | 'watercourses'} unitTypeKey
 * @returns {boolean}
 */
function hasTradingSummary(project, unitTypeKey) {
  const summary = TRADING_SUMMARY_HABITATS[unitTypeKey]
  if (!summary || !hasPostInterventionData(project)) {
    return false
  }

  const figures = project.postIntervention.tradingRules?.[unitTypeKey]
  if (!figures) {
    return (
      !summary.habitatKey || projectHasHabitatData(project, summary.habitatKey)
    )
  }

  const habitats = figures[summary.listKey] ?? []
  return habitats.some((habitat) => summary.bands.has(habitat?.distinctiveness))
}

/**
 * The Trading Rules tile's link: to the trading summary when it has something
 * to show, otherwise none. Without a link the tile keeps its unlinked "View
 * trading rules" text and the backend's Met/Not met tag, as the downloaded
 * report does, so the screen and the report give the same verdict.
 *
 * @param {object | null | undefined} project
 * @param {'areaHabitats' | 'hedgerows' | 'watercourses'} unitTypeKey
 * @param {string} tradingSummaryHref
 * @returns {{ tradingRulesHref: string | null }}
 */
function tradingRulesLink(project, unitTypeKey, tradingSummaryHref) {
  return {
    tradingRulesHref: hasTradingSummary(project, unitTypeKey)
      ? tradingSummaryHref
      : null
  }
}

export { hasTradingSummary, tradingRulesLink }
