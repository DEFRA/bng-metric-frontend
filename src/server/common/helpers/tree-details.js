import { NO_SUPPORTING_INFORMATION as NO_DATA } from './supporting-information.js'

/** A tree point with no Count stands for one tree, as the Metric reads it. */
const DEFAULT_TREE_COUNT = 1

/**
 * Whether a tree has a size class saved: one of the Metric's, whatever its
 * case. A tree with none is Incomplete: its units cannot be worked out
 * (BMD-1117, BMD-1129). By the PO's ruling (created-choice-values.js), a
 * stored value the list does not offer, such as "N/A" from an upload, reads
 * as none.
 *
 * @param {unknown} treeSize
 * @returns {boolean}
 */
export function hasTreeSize(treeSize) {
  return listedTreeSize(treeSize) !== undefined
}

/**
 * The display values an individual tree's details pages add to an area
 * habitat's: its size class (Small to Very large) and, for a legacy tree, the
 * number of trees the point stands for. Its size in hectares is the tree
 * helper's area for that size class times that number.
 *
 * A BNG Service template tree has no Count: each of its points is one tree,
 * so its pages show no number of trees (BMD-1172). A legacy tree can still
 * stand for several, and its row explains an area that is a multiple of its
 * size class's.
 *
 * A tree's size class shows its area per tree in brackets, as the Tree size
 * dropdown does, so a locked page reads the same as an editable one (PO
 * review, BMD-1117). A tree with no size class shows "No data" for it
 * (BMD-1117, BMD-1129).
 *
 * @param {unknown} treeSize
 * @param {unknown} count the feature's Count; blank is one tree
 * @param {boolean} serviceTemplate whether the tree's document was uploaded in
 *   the BNG Service template (isServiceTemplateDocument)
 *
 * @returns {{ treeSizeDisplay: string, treeCountDisplay: string, showTreeCountRow: boolean }}
 */
export function treeDetailsFields(treeSize, count, serviceTemplate) {
  const trees =
    typeof count === 'number' && Number.isSafeInteger(count) && count > 0
      ? count
      : DEFAULT_TREE_COUNT
  const size = listedTreeSize(treeSize)
  return {
    treeSizeDisplay: size === undefined ? NO_DATA : treeSizeLabel(size),
    treeCountDisplay: `${trees}`,
    showTreeCountRow: !serviceTemplate
  }
}

/**
 * "No data" for the size and units of a tree saved with no size class, to
 * spread over the page's own displays, or nothing for a tree with one. Its
 * units cannot be worked out without one, though its saved area still counts
 * towards the habitat list's totals (BMD-1117, BMD-1129). Pass the saved size
 * class: a choice not yet saved changes neither.
 *
 * @param {unknown} treeSize
 * @returns {{ sizeDisplay?: string, habitatUnitsDisplay?: string }}
 */
export function unsizedTreeDisplays(treeSize) {
  return hasTreeSize(treeSize)
    ? {}
    : { sizeDisplay: NO_DATA, habitatUnitsDisplay: NO_DATA }
}

/** The Metric's size classes for an individual tree (guide, Table 15). */
export const TREE_SIZES = Object.freeze([
  'Small',
  'Medium',
  'Large',
  'Very large'
])

/**
 * The area in hectares the Metric gives one tree of each size class (guide,
 * Table 15), as bng-library/metric's INDIVIDUAL_TREE_AREA_HECTARES holds it.
 */
export const TREE_SIZE_AREA_HECTARES = Object.freeze({
  Small: 0.0041,
  Medium: 0.0163,
  Large: 0.0366,
  'Very large': 0.0765
})

/**
 * The Tree size dropdown for a BNG Service template tree whose size class can
 * be edited (BMD-1172): a blank choice, then the Metric's size classes, each
 * with its area per tree in brackets (BMD-1117, BMD-1129), and the saved one
 * chosen whatever its case. The blank choice is chosen when none is saved,
 * and saving it clears the size class, leaving the tree Incomplete.
 *
 * @param {unknown} savedSize
 * @returns {Array<{ value: string, text: string, selected?: boolean }>}
 */
export function treeSizeItems(savedSize) {
  const chosen = listedTreeSize(savedSize)
  return [
    { value: '', text: 'Choose tree size' },
    ...TREE_SIZES.map((size) => ({
      value: size,
      text: treeSizeLabel(size),
      ...(size === chosen ? { selected: true } : {})
    }))
  ]
}

/**
 * A size class with its area per tree in brackets, e.g. "Small (0.0041)": the
 * dropdown's option text and the read-only value alike (BMD-1117).
 *
 * @param {string} size one of TREE_SIZES
 * @returns {string}
 */
function treeSizeLabel(size) {
  return `${size} (${TREE_SIZE_AREA_HECTARES[size]})`
}

/**
 * The Metric's size class a saved one matches whatever its case, or undefined
 * for one not in the list (such as "N/A" from an upload) or none.
 *
 * @param {unknown} savedSize
 * @returns {string | undefined}
 */
function listedTreeSize(savedSize) {
  const saved = typeof savedSize === 'string' ? savedSize.trim() : ''
  return TREE_SIZES.find((size) => size.toLowerCase() === saved.toLowerCase())
}

/**
 * The size class a tree's save sends: the submitted one, blank as null to
 * clear it, or undefined to leave the stored one alone. A listed size class
 * sent back unchanged is not sent. By the PO's ruling
 * (created-choice-values.js), a stored value the list does not offer, such as
 * "N/A", reads as none and shows as the blank choice, so a save that leaves
 * the dropdown there clears it (BMD-1117, BMD-1129).
 *
 * @param {string | undefined} submitted the form's treeSize field
 * @param {unknown} savedSize the stored size class
 * @returns {string | null | undefined}
 */
export function treeSizeToSave(submitted, savedSize) {
  if (submitted === undefined) {
    return undefined
  }
  if (submitted === '') {
    return isBlank(savedSize) ? undefined : null
  }
  return submitted === listedTreeSize(savedSize) ? undefined : submitted
}

const isBlank = (value) => typeof value !== 'string' || value.trim() === ''
