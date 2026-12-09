// Errors the backend saves against a post-intervention habitat once its file
// is accepted, and works out again each time the habitat is saved. Each one
// refuses nothing: the habitat keeps its status and its units, and the error
// is shown in an Errors panel on its details page. The words are
// error-text.yaml's, in its habitat section.

import { habitatErrorText } from '../error-text/error-text.js'
import {
  RETENTION_ENHANCED,
  featureRetentionCategory
} from '../../post-intervention-habitat-details/retention.js'

const WATERCOURSE_TYPE = 'watercourse'

/**
 * Each error, in the order the panel lists them: the field the backend saves
 * it in, and the habitats that can hold it. A habitat of any other kind shows
 * no such error, whatever its field says.
 */
const HABITAT_ERRORS = Object.freeze([
  {
    // An Enhanced watercourse whose post-intervention units are less than the
    // baseline units for the length it enhances.
    field: 'enhancementUnitLoss',
    holds: (type, feature) =>
      type === WATERCOURSE_TYPE &&
      featureRetentionCategory(feature) === RETENTION_ENHANCED
  }
])

/**
 * The Errors panel for a post-intervention habitat, as saved: its heading and
 * the text of each error saved against the habitat. No errors when there are
 * none, and the page shows no panel.
 *
 * @param {string} type the feature's type, as the feature endpoint gives it
 * @param {object} feature the feature as fetched
 * @returns {{ heading: string, errors: string[] }}
 */
function postInterventionErrorsPanel(type, feature) {
  const errors = HABITAT_ERRORS.filter(
    ({ field, holds }) => feature?.[field] === true && holds(type, feature)
  ).map(({ field }) => habitatErrorText(field))
  return { heading: habitatErrorText('errorsHeading'), errors }
}

export { postInterventionErrorsPanel }
