import {
  treeDetailsFields,
  treeSizeItems,
  unsizedTreeDisplays
} from '../../common/helpers/tree-details.js'
import { areaStrategy } from './area.js'
import { buildSelectItems } from './select-items.js'

/** The broad habitat of every individual tree, which an edit cannot change. */
export const INDIVIDUAL_TREES_BROAD_HABITAT = 'Individual trees'

/**
 * The habitat type dropdown for a tree: the Individual trees types the
 * reference data holds, Urban tree and Rural tree, and nothing else, so a tree
 * cannot be made another habitat (BMD-1172). A tree with a type has no blank
 * choice, as the backend refuses a save that clears it; one imported without
 * a type keeps it, so it can still be saved, Incomplete, with a comment.
 *
 * @param {Array<{ name: string, broad: string }>} habitatTypes
 * @param {string | null | undefined} savedType
 */
function treeTypeItems(habitatTypes, savedType) {
  const treeTypes = habitatTypes
    .filter((t) => t.broad === INDIVIDUAL_TREES_BROAD_HABITAT)
    .map((t) => t.name)
  const items = buildSelectItems(treeTypes, savedType, 'Choose habitat type')
  return savedType ? items.filter((item) => item.value !== '') : items
}

/**
 * The tree's size class as saved: on a page shown again after a refused
 * save, the tree carries the user's choice, and the saved one beside it.
 *
 * @param {{ treeSize?: string | null, savedTreeSize?: string | null }} tree
 * @returns {string | null | undefined}
 */
function savedTreeSize(tree) {
  return Object.hasOwn(tree, 'savedTreeSize')
    ? tree.savedTreeSize
    : tree.treeSize
}

/**
 * An individual tree is an area habitat on the details page, with its size
 * class and, for a legacy tree, the number of trees the point stands for
 * besides: the values the surveyor entered, from which its size in hectares
 * comes. A BNG Service template tree's size class can be edited. Its broad
 * habitat is always Individual trees, shown and sent with the form but not
 * editable, and its habitat type is Urban tree or Rural tree.
 *
 * @type {import('./area.js').Strategy}
 */
export const treeStrategy = {
  ...areaStrategy,
  buildViewModel(tree, reference, ctx) {
    return {
      ...areaStrategy.buildViewModel(tree, reference, ctx),
      ...treeDetailsFields(tree.treeSize, tree.count, ctx.serviceTemplate),
      // "No data" for the size and units of a tree saved with no size class
      // (BMD-1117 AC2). A page shown again after a refused save follows the
      // saved size class, not the one chosen, as units change only on save.
      ...unsizedTreeDisplays(savedTreeSize(tree)),
      // A BNG Service template tree's size class is a dropdown (BMD-1172): a
      // new one prices the tree at its area. A legacy tree's stays read-only,
      // as its point can stand for several trees.
      treeSizeOptions: ctx.serviceTemplate
        ? treeSizeItems(tree.treeSize)
        : null,
      showTreeRows: true,
      showBroadHabitatRow: false,
      fixedBroadHabitat: INDIVIDUAL_TREES_BROAD_HABITAT,
      habitatTypeOptions: treeTypeItems(reference.habitatTypes, tree.type),
      // Supporting information is editable on a tree as on any other area
      // habitat (BMD-1112). A legacy tree's Tree size and Number of trees stay
      // read-only, and Broad habitat is fixed while Habitat type offers only
      // the two tree settings (BMD-1172), so a save cannot make the tree
      // another habitat.
      showCommentRow: true
    }
  }
}
