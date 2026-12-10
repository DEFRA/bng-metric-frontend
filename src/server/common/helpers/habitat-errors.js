// Errors the backend saves against a post-intervention habitat once its file
// is accepted, and works out again each time the habitat is saved. Each one
// refuses nothing: the habitat keeps its status and its units. The error is
// shown in an Errors panel on the habitat's details page, under the heading
// error-text.yaml gives it, and in a row of the Actions table on the Project
// Summary page. The words are error-text.yaml's, in its habitat and actions
// sections.

import { habitatErrorText } from '../error-text/error-text.js'
import {
  RETENTION_ENHANCED,
  featureRetentionCategory
} from '../../post-intervention-habitat-details/retention.js'

/**
 * Each error, in the order the panels list them: the field the backend saves
 * it in, and the habitats that can hold it, by their type as the feature
 * endpoint gives it, their layer in the project document, and their
 * intervention. A habitat of any other kind shows no such error, whatever its
 * field says.
 */
const HABITAT_ERRORS = Object.freeze([
  {
    // An Enhanced watercourse whose post-intervention units are less than the
    // baseline units for the length it enhances.
    field: 'enhancementUnitLoss',
    type: 'watercourse',
    layer: 'watercourses',
    intervention: RETENTION_ENHANCED
  }
])

/** Whether `error` is saved against a feature of `type`. */
function holdsError(error, type, feature) {
  return (
    feature?.[error.field] === true &&
    type === error.type &&
    featureRetentionCategory(feature) === error.intervention
  )
}

/**
 * The Errors panels for a post-intervention habitat, as saved: one for each
 * heading the errors saved against it have, in the order its first error
 * comes, listing the text of each error with that heading. None when the
 * habitat has no errors, and the page shows no panel.
 *
 * @param {string} type the feature's type, as the feature endpoint gives it
 * @param {object} feature the feature as fetched
 * @returns {{ heading: string, errors: string[] }[]}
 */
function postInterventionErrorsPanels(type, feature) {
  const held = HABITAT_ERRORS.filter((error) =>
    holdsError(error, type, feature)
  )
  const panels = new Map()
  for (const { field } of held) {
    const { heading, text } = habitatErrorText(field)
    if (!panels.has(heading)) {
      panels.set(heading, { heading, errors: [] })
    }
    panels.get(heading).errors.push(text)
  }
  return [...panels.values()]
}

/**
 * Every post-intervention habitat in a project with an error saved against
 * it, one entry for each habitat and error, by error, then in the order the
 * project holds the habitats.
 *
 * @param {object} project the project document
 * @returns {{ feature: object, field: string }[]}
 */
function postInterventionHabitatErrors(project) {
  return HABITAT_ERRORS.flatMap((error) => {
    const features = project?.postIntervention?.[error.layer]
    return (Array.isArray(features) ? features : [])
      .filter((feature) => holdsError(error, error.type, feature))
      .map((feature) => ({ feature, field: error.field }))
  })
}

export { postInterventionErrorsPanels, postInterventionHabitatErrors }
