// Shared by the server render and the browser. A habitat's Ref link in a
// habitat list carries this id, so a link to the list with it as the URL
// fragment opens the list at that habitat's row. The id is the habitat's
// featureId, never its place in the table.
export const HABITAT_ROW_ID_PREFIX = 'habitat-row-'

/**
 * The id of a habitat's Ref link in a habitat list.
 *
 * @param {string} featureId
 * @returns {string}
 */
export function habitatRowId(featureId) {
  return `${HABITAT_ROW_ID_PREFIX}${featureId}`
}
