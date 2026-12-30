import {
  loadCreatedAreaReference,
  loadEnhancedAreaReference
} from './created-edit-reference.js'
import {
  CREATED_HEDGEROW_KIND,
  ENHANCED_HEDGEROW_KIND
} from './hedgerow-edit-kinds.js'
import { CREATED_TREE_KIND, ENHANCED_TREE_KIND } from './tree-edit-kinds.js'
import {
  CREATED_WATERCOURSE_KIND,
  ENHANCED_WATERCOURSE_KIND
} from './watercourse-edit-kinds.js'
export { enhancedTreeReference } from './tree-edit-kinds.js'
export {
  loadCreatedAreaReference,
  loadCreatedHedgerowReference,
  loadCreatedTreeReference,
  loadCreatedWatercourseReference,
  loadEnhancedTreeReference,
  _resetCreatedAreaReferenceCache
} from './created-edit-reference.js'
import {
  buildCreatedEditFields,
  ENCROACHMENT_FIELDS,
  FIELD_ORDER
} from './created-area-edit-fields.js'
import { featureRetentionCategory } from './retention.js'
import Joi from 'joi'

import {
  createdAreaDerived,
  createdDerivedInputsUnchanged,
  selectedHabitat,
  YEAR_OPTIONS
} from '../../shared/created-area-details.js'
import { uploadFileHref } from '../common/helpers/upload-file-navigation.js'
import { formatAreaHectaresValue } from '../common/helpers/format-habitat-values.js'
import {
  TREE_SIZES,
  treeSizeItems,
  unsizedTreeDisplays
} from '../common/helpers/tree-details.js'
import { createdUnitsDisplay } from './view-only-shared.js'
import {
  AREA_SECTIONS_TEMPLATE,
  AREA_SIZE_LABEL,
  EDIT_SUPPORTING_INFORMATION_HINT,
  MAX_REF_LENGTH
} from './constants.js'
import { postInterventionBackHref } from './navigation.js'
import { buildCreatedAreaViewOnlyViewModel } from './created-area-view-only-view-model.js'
import { buildEnhancedAreaViewOnlyViewModel } from './enhanced-area-view-only-view-model.js'
import {
  createdAreaValues,
  supportedCreatedValues
} from './created-choice-values.js'
export { createdAreaValues } from './created-choice-values.js'
export { saveCreatedArea } from './created-area-save.js'
import { formErrorText } from '../common/error-text/error-text.js'
import { HABITAT_REF_ERROR } from '../common/helpers/habitat-ref.js'
import {
  commentFormFields,
  commentRefusals
} from '../common/helpers/habitat-comment.js'
import { pageText } from '../common/page-content/page-content.js'

// A { summary, inline } pair from error-text.yaml's forms section, frozen as it
// is shared by every request.
const formError = (field, rule, values) =>
  Object.freeze(formErrorText(field, rule, values))

const ERRORS = Object.freeze({
  refInvalid: HABITAT_REF_ERROR,
  refTooLong: formError('habitatRef', 'tooLong', { max: MAX_REF_LENGTH }),
  timingBoth: formError('advanceOrDelay', 'both'),
  broadHabitat: formError('broadHabitat', 'invalid'),
  condition: formError('condition', 'notForHabitatType'),
  strategicSignificance: formError('strategicSignificance', 'invalid'),
  watercourseEncroachment: formError('watercourseEncroachment', 'invalid'),
  riparianEncroachment: formError('riparianEncroachment', 'invalid')
})

// The words the page's script (created-area-details.js) needs as the user
// changes a field, to tell a screen reader which results have changed.
const CLIENT_WORDS = Object.freeze({
  notAvailable: pageText('post-intervention-habitat-details', 'notAvailable'),
  results: {
    distinctivenessDisplay: pageText(
      'post-intervention-habitat-details',
      'distinctivenessMultiplier'
    ),
    standardTimeToTargetDisplay: pageText(
      'post-intervention-habitat-details',
      'standardTimeToTarget'
    ),
    standardDifficultyDisplay: pageText(
      'post-intervention-habitat-details',
      'standardDifficulty'
    ),
    finalTimeToTargetDisplay: pageText(
      'post-intervention-habitat-details',
      'finalTimeToTargetMultiplier'
    ),
    appliedDifficultyMultiplierDisplay: pageText(
      'post-intervention-habitat-details',
      'appliedDifficulty'
    )
  }
})

const CREATED_AREA_KIND = {
  loadReference: loadCreatedAreaReference,
  label: 'Area habitat',
  optionalReference: false,
  readOnlyTemplate: AREA_SECTIONS_TEMPLATE,
  buildBase: buildCreatedAreaViewOnlyViewModel,
  formatSize: (feature) => formatAreaHectaresValue(feature.sizeSquareMetres),
  sizeLabel: AREA_SIZE_LABEL,
  backType: 'habitat',
  savePath: 'habitats',
  hasBroadHabitat: true,
  hasComment: true,
  habitatTypeError: formError('habitatType', 'notInBroadHabitat')
}

// BMD-1045: an Enhanced area is edited on the Created area form, with the
// choices limited to the valid enhancements of its baseline. Its fields,
// validation, derived values, timing labels and save are the Created area's;
// a refused enhancement blames the condition, and it falls back to its
// read-only page while the backend does not serve the area enhancement
// reference.
const ENHANCED_AREA_KIND = Object.freeze({
  ...CREATED_AREA_KIND,
  loadReference: (feature) => loadEnhancedAreaReference(feature?.baseline),
  label: 'Enhanced area habitat',
  optionalReference: true,
  buildBase: buildEnhancedAreaViewOnlyViewModel,
  conditionError: formError('condition', 'notValidEnhancement')
  // hasComment comes from the Created area kind (BMD-1190).
  // No timingLabels: BMD-1045 AC1 labels Advance and Delay as the Created
  // area does, "Habitat created in advance" and "Delay in starting habitat
  // creation", as per Figma.
})

export const CREATED_EDIT_KINDS = {
  habitat: CREATED_AREA_KIND,
  watercourse: CREATED_WATERCOURSE_KIND,
  hedgerow: CREATED_HEDGEROW_KIND,
  tree: CREATED_TREE_KIND,
  enhancedTree: ENHANCED_TREE_KIND,
  enhancedHabitat: ENHANCED_AREA_KIND,
  enhancedHedgerow: ENHANCED_HEDGEROW_KIND,
  enhancedWatercourse: ENHANCED_WATERCOURSE_KIND
}

function createdKind(reference) {
  if (!Object.hasOwn(CREATED_EDIT_KINDS, reference.featureType)) {
    throw new Error(
      `Unsupported Created feature type: ${reference.featureType}`
    )
  }
  return CREATED_EDIT_KINDS[reference.featureType]
}

export const createdAreaPayloadSchema = Joi.object({
  projectId: Joi.string().uuid().required(),
  featureId: Joi.string().uuid().required(),
  ref: Joi.string().allow('').required(),
  broadHabitat: Joi.string().allow('').required(),
  habitatType: Joi.string().allow('').required(),
  condition: Joi.string().allow('').required(),
  strategicSignificance: Joi.string().allow('').required(),
  advanceYears: Joi.string()
    .valid('', ...YEAR_OPTIONS)
    .required(),
  delayYears: Joi.string()
    .valid('', ...YEAR_OPTIONS)
    .required(),
  // Supporting information (BMD-1153). No length limit here: a long comment
  // must reach the handler and be shown as a field error, not a 400.
  comment: Joi.string().allow('').optional(),
  returnUrl: Joi.string().allow('').optional(),
  crumb: Joi.string().optional()
})

// A Created tree's form also sends its size class when it can be edited.
export const createdTreePayloadSchema = createdAreaPayloadSchema.keys({
  treeSize: Joi.string()
    .valid('', ...TREE_SIZES)
    .optional()
})

export const createdHedgerowPayloadSchema = createdAreaPayloadSchema.fork(
  'broadHabitat',
  (schema) => schema.forbidden()
)

export const createdWatercoursePayloadSchema =
  createdHedgerowPayloadSchema.keys(
    Object.fromEntries(
      ENCROACHMENT_FIELDS.map((field) => [
        field,
        Joi.string().allow('').required()
      ])
    )
  )

export function createdReferenceForFeature(reference, feature) {
  const kind = createdKind(reference)
  return {
    ...(kind.forFeature ? kind.forFeature(reference, feature) : reference),
    hasBroadHabitat: kind.hasBroadHabitat
  }
}

// The stored values as the page shows them: a choice its list does not offer
// is blank (supportedCreatedValues).
function createdEditValues(feature, reference) {
  const kind = createdKind(reference)
  return supportedCreatedValues(
    withFixedBroadHabitat(createdAreaValues(feature), kind),
    reference,
    kind
  )
}

/**
 * The values with a kind's fixed broad habitat in place of whatever was
 * stored or posted: a tree is always Individual trees, so its habitat types,
 * conditions and checks are read against that, however the tree was saved.
 *
 * @param {object} values
 * @param {{ fixedBroadHabitat?: string }} kind
 * @returns {object}
 */
export function withFixedBroadHabitat(values, kind) {
  return kind.fixedBroadHabitat
    ? { ...values, broadHabitat: kind.fixedBroadHabitat }
    : values
}

function validateReference(ref, errors) {
  if (!ref.trim() || !ref.isWellFormed() || ref.includes('\uFFFD')) {
    errors.ref = ERRORS.refInvalid
    return
  }
  if (Array.from(ref.trim()).length > MAX_REF_LENGTH) {
    errors.ref = ERRORS.refTooLong
  }
}

function validateCreatedTiming(values, errors) {
  if (
    Number.parseFloat(values.advanceYears) > 0 &&
    Number.parseFloat(values.delayYears) > 0
  ) {
    errors.advanceYears = ERRORS.timingBoth
    errors.delayYears = errors.advanceYears
  }
}

function invalidChoice(values, field, options) {
  const value = values[field]
  return Boolean(value) && !options.includes(value)
}

export function validateCreatedArea(values, reference) {
  const errors = {}
  validateReference(values.ref, errors)
  validateCreatedTiming(values, errors)
  const kind = createdKind(reference)
  const type = selectedHabitat(reference, values)
  const choices = {
    ...(!kind.hasBroadHabitat
      ? {}
      : {
          broadHabitat: [...new Set(reference.habitatTypes.map((t) => t.broad))]
        }),
    habitatType: reference.habitatTypes
      .filter((t) => !kind.hasBroadHabitat || t.broad === values.broadHabitat)
      .map((t) => t.name),
    condition: (type?.conditions ?? []).map((c) => c.condition),
    strategicSignificance: reference.strategicSignificance.map((s) => s.value),
    ...(kind.hasEncroachments
      ? Object.fromEntries(
          ENCROACHMENT_FIELDS.map((field) => [field, reference[field]])
        )
      : {})
  }
  if (kind.habitatTypeRequired && !values.habitatType) {
    errors.habitatType = kind.habitatTypeError
  }
  for (const [field, options] of Object.entries(choices)) {
    if (invalidChoice(values, field, options)) {
      const messages = {
        broadHabitat: ERRORS.broadHabitat,
        habitatType: kind.habitatTypeError,
        condition: kind.conditionError ?? ERRORS.condition,
        strategicSignificance: ERRORS.strategicSignificance,
        watercourseEncroachment: ERRORS.watercourseEncroachment,
        riparianEncroachment: ERRORS.riparianEncroachment
      }
      errors[field] = messages[field]
    }
  }
  validateCreatedComment(values, kind, errors)
  return errors
}

/**
 * A Created habitat's supporting information breaks the same rules as a
 * baseline habitat's (BMD-1112), and, like any other field error, stops the
 * whole page being saved. `errors.comment` is a list, as both rules can be
 * broken at once.
 *
 * @param {{ comment?: string }} values
 * @param {{ hasComment?: boolean }} kind
 * @param {object} errors
 */
function validateCreatedComment(values, kind, errors) {
  if (!kind.hasComment) {
    return
  }
  const refusals = commentRefusals(values.comment)
  if (refusals.length > 0) {
    errors.comment = refusals
  }
}

/**
 * The supporting information box, for a kind that has one: the comment typed
 * when the page is shown again, otherwise the one saved.
 *
 * @param {object} feature
 * @param {{ hasComment?: boolean }} kind
 * @param {{ comment?: string }} values
 * @param {object} errors
 * @returns {object}
 */
function createdCommentFields(feature, kind, values, errors) {
  if (!kind.hasComment) {
    return { showCommentRow: false, commentErrors: [] }
  }
  const { commentErrors, commentInput } = commentFormFields({
    savedComment: feature.comment,
    submittedComment: values.comment,
    refusals: errors.comment
  })
  return {
    showCommentRow: true,
    commentHint: EDIT_SUPPORTING_INFORMATION_HINT,
    commentInput,
    commentErrors
  }
}

function createdAreaDisplayFields(feature, reference, values, base) {
  const baseline = feature.baseline?.condition
  const baselineCondition = typeof baseline === 'string' ? baseline : ''
  const originalDerived = createdAreaDerived(
    reference,
    createdAreaValues(feature),
    baselineCondition
  )
  const derived = createdAreaDerived(reference, values, baselineCondition)
  const originalValues = createdEditValues(feature, reference)
  for (const field of Object.keys(derived)) {
    const sameInputs = createdDerivedInputsUnchanged(
      field,
      values,
      originalValues
    )
    if (
      sameInputs &&
      derived[field] &&
      derived[field] === originalDerived[field] &&
      base[field]
    ) {
      derived[field] = base[field]
    }
  }
  return { baselineCondition, ...derived }
}

function createdReferenceJson(reference, storedValues, storedDisplay, derived) {
  return JSON.stringify({
    ...reference,
    storedPreview: {
      values: storedValues,
      labels: Object.fromEntries(
        Object.keys(derived).map((field) => [field, storedDisplay[field]])
      )
    }
  }).replaceAll('<', String.raw`\u003c`)
}

/**
 * The hint for an imported reference too long to save, shown when the page
 * first loads, or null.
 *
 * @param {boolean} initialLoad
 * @param {string} ref
 * @returns {string | null}
 */
function importedReferenceHint(initialLoad, ref) {
  return initialLoad && Array.from(ref.trim()).length > MAX_REF_LENGTH
    ? pageText('post-intervention-habitat-details', 'importedReference', {
        max: MAX_REF_LENGTH
      })
    : null
}

/**
 * The Tree size dropdown, for a Created tree: its
 * planted size class, or the one the user chose, blank included, when the
 * page is shown again. Null for any other kind, which shows its size class
 * read-only.
 */
function createdTreeSizeField(feature, kind, values) {
  if (!kind.editsTreeSize) {
    return null
  }
  return {
    id: 'treeSize',
    label: pageText('habitat-details', 'treeSize'),
    items: treeSizeItems(values.treeSize ?? feature.proposed?.treeSize)
  }
}

function createdUploadHref(ctx, feature, returnUrl) {
  return uploadFileHref(
    ctx.projectId,
    `/post-intervention-habitat-details?${new URLSearchParams({ projectId: ctx.projectId, featureId: feature.featureId, returnUrl })}`
  )
}

// A backend refusal comes first, unlinked; then each field's error in page
// order, leaving out the delay error when the advance one is shown. The
// supporting information is last on the page, so its errors come last.
function createdErrorList(errors, refusal, commentErrors) {
  return [
    ...(refusal ? [{ text: refusal.summaryOnly }] : []),
    ...FIELD_ORDER.filter(
      (field) =>
        errors[field] && (field !== 'delayYears' || !errors.advanceYears)
    ).map((field) => ({
      text: errors[field].summary,
      href: `#${field}`
    })),
    ...commentErrors
  ]
}

/**
 * The Created edit page's view model. `values` and `errors` are set when the
 * form's own checks refused a save, and `ctx.refusal` when the backend refused
 * one for a reason no one field can put right (`summaryOnly`, as
 * stored-value-refusal.js gives), which the error summary shows unlinked.
 */
export function buildCreatedAreaEditViewModel(
  feature,
  reference,
  ctx,
  values = null,
  errors = {}
) {
  reference = createdReferenceForFeature(reference, feature)
  const kind = createdKind(reference)
  const base = kind.buildBase(
    {
      ...feature,
      retentionCategory: featureRetentionCategory(feature)
    },
    ctx
  )
  const initialLoad = values === null
  const storedValues = createdEditValues(feature, reference)
  values ??= storedValues
  const { baselineCondition, ...derived } = createdAreaDisplayFields(
    feature,
    reference,
    values,
    base
  )
  const storedDisplay = createdAreaDisplayFields(
    feature,
    reference,
    storedValues,
    base
  )
  const backHref = postInterventionBackHref(
    ctx.projectId,
    kind.backType,
    ctx.returnUrl
  )
  const { commentErrors, ...commentFields } = createdCommentFields(
    feature,
    kind,
    values,
    errors
  )
  return {
    ...base,
    ...derived,
    habitatUnitsDisplay: createdUnitsDisplay(feature),
    sizeDisplay: kind.formatSize(feature),
    // A tree saved with no size class has no size or units to show
    // (BMD-1129 AC2), whatever the form now holds.
    ...(kind.isTree ? unsizedTreeDisplays(feature.proposed?.treeSize) : {}),
    sizeLabel: kind.sizeLabel,
    pageTitle: `${Object.keys(errors).length || ctx.refusal ? 'Error: ' : ''}${base.pageTitle}`,
    projectId: ctx.projectId,
    featureId: feature.featureId,
    values,
    errors,
    baselineCondition,
    referenceHint: importedReferenceHint(initialLoad, values.ref),
    errorList: createdErrorList(errors, ctx.refusal, commentErrors),
    ...commentFields,
    fixedBroadHabitat: kind.fixedBroadHabitat ?? null,
    fields: buildCreatedEditFields(reference, values, kind),
    treeSizeField: createdTreeSizeField(feature, kind, values),
    clientWords: JSON.stringify(CLIENT_WORDS),
    referenceJson: createdReferenceJson(
      reference,
      storedValues,
      storedDisplay,
      derived
    ),
    formAction: '/post-intervention-habitat-details',
    backHref,
    cancelHref: backHref,
    returnUrl: backHref,
    uploadHref: createdUploadHref(ctx, feature, backHref)
  }
}
