import { describe, it, expect } from 'vitest'

import {
  buildRetainedTreeViewOnlyViewModel,
  buildTreeSectionsViewOnlyViewModel
} from './tree-view-only-view-model.js'

const ctx = {
  projectId: 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d',
  projectName: 'Test Project',
  baselineFeatureId: 'cccccccc-cccc-cccc-cccc-cccccccccccc',
  serviceTemplate: true
}

/** A tree that keeps a stored area and units, whatever its size class. */
function tree(retentionCategory, treeSize) {
  return {
    ref: 'T001',
    sizeSquareMetres: 163,
    units: 0.2,
    retentionCategory,
    proposed: {
      broadType: 'Individual trees',
      type: 'Urban tree',
      condition: 'Moderate',
      conditionScore: 2,
      distinctiveness: 'Medium',
      distinctivenessScore: 4,
      treeSize
    }
  }
}

const BUILDERS = [
  ['Retained', buildRetainedTreeViewOnlyViewModel],
  ['Enhanced', buildTreeSectionsViewOnlyViewModel],
  ['Created', buildTreeSectionsViewOnlyViewModel]
]

describe('the read-only tree view models', () => {
  it.each(BUILDERS)(
    'shows a %s tree’s size class, size and units',
    (retention, build) => {
      const vm = build(tree(retention, 'Medium'), ctx)

      expect(vm.treeSizeDisplay).toBe('Medium (0.0163)')
      expect(vm.sizeDisplay).not.toBe('No data')
      expect(vm.habitatUnitsDisplay).toBe('0.20')
      expect(vm.showTreeRows).toBe(true)
    }
  )

  // BMD-1117, BMD-1129: a tree with no size class has no units, though it
  // keeps its stored area. By the PO's ruling, one not in the list reads as
  // none.
  it.each(
    BUILDERS.flatMap(([retention, build]) =>
      [null, 'N/A'].map((treeSize) => [retention, treeSize, build])
    )
  )(
    'shows no data for the size class, size and units of a %s tree whose size class is %j',
    (retention, treeSize, build) => {
      const vm = build(tree(retention, treeSize), ctx)

      expect(vm.treeSizeDisplay).toBe('No data')
      expect(vm.sizeDisplay).toBe('No data')
      expect(vm.habitatUnitsDisplay).toBe('No data')
    }
  )
})
