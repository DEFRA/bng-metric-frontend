import { isSafeRelativePath } from '../common/helpers/upload-file-navigation.js'
import { habitatDetailsDestination } from '../common/helpers/habitat-details-destination.js'
import { detailsReturnHref } from '../common/helpers/habitat-details-return.js'
import { DETAILS_ROUTE } from './retained-ref-edit.js'

export function postInterventionBackHref(projectId, type, returnUrl) {
  const destination = habitatDetailsDestination(
    projectId,
    type,
    'postIntervention'
  )
  return isSafeRelativePath(returnUrl) &&
    (returnUrl === destination || returnUrl.startsWith(`${destination}#`))
    ? returnUrl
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
