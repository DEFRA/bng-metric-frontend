import { isSafeRelativePath } from '../common/helpers/safe-relative-path.js'
import { habitatDetailsDestination } from '../common/helpers/habitat-details-destination.js'
import {
  detailsReturnHref,
  habitatRowHref,
  isListHref
} from '../common/helpers/habitat-details-return.js'
import { DETAILS_ROUTE } from './retained-ref-edit.js'

/**
 * Where Back, Cancel and a successful save go from a post-intervention
 * habitat's details page: its own list, which `returnUrl` names when the page
 * was opened from it. Then they go to the habitat's row, on the tab that
 * holds it.
 *
 * @param {string} projectId
 * @param {string} type the habitat's type
 * @param {string | undefined} returnUrl
 * @param {string} featureId
 * @returns {string}
 */
export function postInterventionBackHref(
  projectId,
  type,
  returnUrl,
  featureId
) {
  const destination = habitatDetailsDestination(
    projectId,
    type,
    'postIntervention'
  )
  return isSafeRelativePath(returnUrl) && isListHref(returnUrl, destination)
    ? habitatRowHref(destination, featureId)
    : destination
}

/**
 * A view model whose "View baseline details" link names this page in
 * returnUrl, so the baseline page's Back and Cancel come back here. The
 * page's own returnUrl is kept, so its Back still goes where it did.
 *
 * @param {object} viewModel
 * @param {{ projectId: string, featureId: string, returnUrl?: string }} page
 * @returns {object}
 */
export function withBaselineReturn(
  viewModel,
  { projectId, featureId, returnUrl }
) {
  const params = new URLSearchParams({ featureId, projectId })
  if (returnUrl) {
    params.set('returnUrl', returnUrl)
  }
  return {
    ...viewModel,
    viewBaselineHref: detailsReturnHref(
      viewModel.viewBaselineHref,
      `${DETAILS_ROUTE}?${params.toString()}`
    )
  }
}
