import { formatSummaryAreaSize } from '../common/helpers/format-habitat-values.js'
import { NET_GAIN_TARGET_PERCENTAGE } from '../common/helpers/unit-summary.js'

const NOT_AVAILABLE = 'N/A'

/**
 * The facts about the whole site, shown at the foot of the project summary
 * (BMD-1252).
 *
 * The red line boundary area is the baseline's site size: the sum of its
 * habitat parcels, without individual trees, green walls and intertidal hard
 * structures. The backend refuses an upload whose parcels do not fill the red
 * line, so the two agree. The baseline's is used because the page always has
 * a baseline, and need not have a post intervention.
 *
 * @param {object} project
 * @returns {{ targetPercentage: string, redLineBoundaryArea: string }}
 */
function buildSiteDetails(project) {
  const siteSquareMetres =
    project?.baseline?.habitatSizes?.site?.totalSquareMetres

  return {
    targetPercentage: `${NET_GAIN_TARGET_PERCENTAGE}%`,
    redLineBoundaryArea:
      formatSummaryAreaSize(siteSquareMetres) || NOT_AVAILABLE
  }
}

export { buildSiteDetails }
