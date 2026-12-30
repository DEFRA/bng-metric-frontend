// The edit kinds an individual tree's post-intervention details page uses: a
// Created tree's and an Enhanced tree's (CREATED_EDIT_KINDS in
// created-area-edit.js), and how an Enhanced tree's choices are narrowed to it.

import {
  loadCreatedTreeReference,
  loadEnhancedTreeReference
} from './created-edit-reference.js'
import { buildTreeSectionsViewOnlyViewModel } from './tree-view-only-view-model.js'
import { INDIVIDUAL_TREES_BROAD_HABITAT } from '../baseline-habitat-details/strategies/tree.js'
import { formatAreaHectaresValue } from '../common/helpers/format-habitat-values.js'
import { formErrorText } from '../common/error-text/error-text.js'
import { AREA_SECTIONS_TEMPLATE, AREA_SIZE_LABEL } from './constants.js'
import { pageText } from '../common/page-content/page-content.js'

// What a Created and an Enhanced tree are edited with alike. A tree stays a
// tree: its broad habitat is always Individual trees, shown and sent but not
// editable, and its habitat type must be Urban tree or Rural tree. Until the
// backend serves its reference, it keeps its read-only page. Both have the supporting
// information box (BMD-1153, BMD-1190).
const TREE_KIND_BASE = Object.freeze({
  label: 'Tree',
  isTree: true,
  optionalReference: true,
  readOnlyTemplate: AREA_SECTIONS_TEMPLATE,
  buildBase: buildTreeSectionsViewOnlyViewModel,
  formatSize: (feature) => formatAreaHectaresValue(feature.sizeSquareMetres),
  sizeLabel: AREA_SIZE_LABEL,
  backType: 'tree',
  savePath: 'trees',
  hasBroadHabitat: true,
  fixedBroadHabitat: INDIVIDUAL_TREES_BROAD_HABITAT,
  habitatTypeRequired: true,
  habitatTypeError: Object.freeze(formErrorText('habitatType', 'invalidTree')),
  hasComment: true
})

/**
 * A Created tree is a creation, whatever its row says it was at baseline. An
 * Existing tree whose condition gets worse is recorded as its baseline tree
 * lost and a tree created, so its page shows the standard Created fields and
 * names no baseline condition in its time to target.
 *
 * @param {object} feature the post-intervention tree
 * @returns {object}
 */
const withoutBaselineCondition = (feature) => ({
  ...feature,
  baseline: { ...feature.baseline, condition: null }
})

/**
 * A Created individual tree, edited as a Created area habitat is, with its
 * supporting information (BMD-1153). Its planted size class can be edited
 * too (BMD-1172); an Enhanced tree's is its
 * baseline tree's, so is shown, not edited.
 */
export const CREATED_TREE_KIND = Object.freeze({
  ...TREE_KIND_BASE,
  editsTreeSize: true,
  loadReference: loadCreatedTreeReference,
  normaliseFeature: withoutBaselineCondition
})

/**
 * An Enhanced tree's setting: its proposed one, or, where its file left that
 * blank, its baseline one, as the service reads it. The page shows it as the
 * selected habitat type.
 *
 * @param {object} feature the post-intervention tree
 * @returns {string | null}
 */
function enhancedTreeSetting(feature) {
  return feature.proposed?.type ?? feature.baseline?.type ?? null
}

/**
 * The Enhanced tree with its setting filled in where its file left it blank,
 * so the page selects, offers and saves the setting the backend reads.
 *
 * @param {object} feature the post-intervention tree
 * @returns {object}
 */
export function withEnhancedTreeSetting(feature) {
  if (feature.proposed?.type) {
    return feature
  }
  return {
    ...feature,
    proposed: { ...feature.proposed, type: enhancedTreeSetting(feature) }
  }
}

/**
 * The target conditions an Enhanced tree is offered. One whose baseline
 * condition the Metric scores is offered the better ones. One whose baseline
 * condition it does not, such as a blank one or "N/A", is
 * not checked by the service (checkTreeEnhancement), so it keeps its stored
 * target condition as its only choice, with no time to target shown, and can
 * still be saved.
 *
 * @param {object} type a habitat type of the enhancement reference
 * @param {object} feature the post-intervention tree
 * @returns {Array<{ condition: string, score: number, years?: number | string, difficultySteps?: object[] }>}
 */
function enhancedTreeConditions(type, feature) {
  const baselineCondition = feature.baseline?.condition
  if (Object.hasOwn(type.enhancements ?? {}, baselineCondition)) {
    return type.enhancements[baselineCondition]
  }
  const {
    condition: stored,
    conditionScore,
    difficulty,
    difficultyMultiplier
  } = feature.proposed ?? {}
  if (!stored) {
    return []
  }
  // The Metric cannot price an advance from a baseline condition it does not
  // score, so the page shows the band the tree was saved with, as its view
  // page does.
  const kept = { condition: stored, score: conditionScore ?? '' }
  return difficulty
    ? [
        {
          ...kept,
          difficultySteps: [
            { fromAdvanceYears: 0, difficulty, difficultyMultiplier }
          ]
        }
      ]
    : [kept]
}

/**
 * The tree enhancement reference narrowed to one Enhanced tree: both habitat
 * types, Urban tree and Rural tree, as the Metric lets an enhanced tree
 * switch between them (BMD-1243), each offering only the target conditions
 * its baseline condition can be enhanced to. Each type keeps its
 * `enhancements`, so narrowing an already narrowed reference gives the same
 * choices.
 *
 * @param {object} reference from loadEnhancedTreeReference
 * @param {object} feature the post-intervention tree
 * @returns {object}
 */
export function enhancedTreeReference(reference, feature) {
  return {
    ...reference,
    habitatTypes: reference.habitatTypes.map((type) => ({
      ...type,
      conditions: enhancedTreeConditions(type, feature)
    }))
  }
}

/**
 * An Enhanced individual tree, edited on the Created tree's page. Its size
 * and Native or Non-native type are its baseline tree's, but it may switch
 * between Urban tree and Rural tree (BMD-1243). Its target condition is
 * offered only as one better than its baseline condition, with the Metric's
 * enhancement time to target (enhancedTreeReference).
 */
export const ENHANCED_TREE_KIND = Object.freeze({
  ...TREE_KIND_BASE,
  loadReference: loadEnhancedTreeReference,
  conditionError: Object.freeze(
    formErrorText('condition', 'notBetterThanBaseline')
  ),
  timingLabels: Object.freeze({
    advanceYears: pageText(
      'post-intervention-habitat-details',
      'enhancedInAdvance'
    ),
    delayYears: pageText(
      'post-intervention-habitat-details',
      'enhancementDelay'
    )
  }),
  forFeature: enhancedTreeReference,
  normaliseFeature: withEnhancedTreeSetting
})
