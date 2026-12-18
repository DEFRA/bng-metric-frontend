import { buildAreaViewOnlyViewModel } from './area-view-only-view-model.js'
import { buildAreaSectionsViewOnlyFields } from './area-sections-view-only-shared.js'
import {
  treeDetailsFields,
  unsizedTreeDisplays
} from '../common/helpers/tree-details.js'

/**
 * The read-only view models for a post-intervention individual tree: an area
 * habitat's, on the area templates, with the tree's size class, the value the
 * surveyor entered (`showTreeRows`). A Retained or Enhanced tree keeps its
 * baseline tree's size class, so its proposed side gives it in every case.
 */

/**
 * @param {object} feature the raw feature from the PI feature endpoint
 * @param {{ projectId: string, projectName: string, baselineFeatureId: string|null}} ctx
 * @returns {object}
 */
export function buildRetainedTreeViewOnlyViewModel(feature, ctx) {
  return {
    ...buildAreaViewOnlyViewModel(feature, ctx),
    ...treeDetailsFields(feature.proposed?.treeSize),
    ...unsizedTreeDisplays(feature.proposed?.treeSize),
    showTreeRows: true
  }
}

/**
 * Enhanced and Created trees: the two-section layout, with time to target and
 * difficulty.
 *
 * @param {object} feature
 * @param {{ projectId: string, projectName: string, baselineFeatureId: string|null}} ctx
 * @returns {object}
 */
export function buildTreeSectionsViewOnlyViewModel(feature, ctx) {
  return {
    ...buildAreaSectionsViewOnlyFields(feature, ctx),
    ...treeDetailsFields(feature.proposed?.treeSize),
    ...unsizedTreeDisplays(feature.proposed?.treeSize),
    showTreeRows: true
  }
}
