import Boom from '@hapi/boom'
import Joi from 'joi'
import { statusCodes } from '../common/constants.js'
import { pageErrorText } from '../common/error-text/error-text.js'

import {
  fetchFeature,
  fetchProject
} from '../common/helpers/habitat-details-controller.js'
import { HABITAT_UPLOAD_TYPES } from '../common/helpers/habitat-upload-types.js'
import { detailsReturnHref } from '../common/helpers/habitat-details-return.js'
import { postInterventionFlagTexts } from '../common/helpers/orange-flags.js'
import { VERTICAL_HABITAT_TYPE } from '../common/helpers/vertical-habitats.js'
import { buildAreaViewOnlyViewModel } from './area-view-only-view-model.js'
import { buildCreatedAreaViewOnlyViewModel } from './created-area-view-only-view-model.js'
import { buildEnhancedAreaViewOnlyViewModel } from './enhanced-area-view-only-view-model.js'
import { buildEnhancedHedgerowViewOnlyViewModel } from './enhanced-hedgerow-view-only-view-model.js'
import { buildEnhancedWatercourseViewOnlyViewModel } from './enhanced-watercourse-view-only-view-model.js'
import { buildHedgerowViewOnlyViewModel } from './hedgerow-view-only-view-model.js'
import {
  buildRetainedTreeViewOnlyViewModel,
  buildTreeSectionsViewOnlyViewModel
} from './tree-view-only-view-model.js'
import { buildWatercourseViewOnlyViewModel } from './watercourse-view-only-view-model.js'
import {
  baselineFeatureIdFor,
  isServiceTemplateProject
} from './baseline-feature-link.js'
import {
  HABITAT_REF_ERROR,
  HABITAT_REF_IN_USE_ERROR,
  habitatRefRefusal,
  isRefUnchanged
} from '../common/helpers/habitat-ref.js'
import { shownSaveRefusal } from './created-save-refusal.js'
import { AREA_SECTIONS_TEMPLATE, PI_DETAILS_HEADING } from './constants.js'
import { postInterventionBackHref } from './navigation.js'
import {
  buildCreatedAreaEditViewModel,
  createdAreaPayloadSchema,
  createdTreePayloadSchema,
  CREATED_EDIT_KINDS,
  createdHedgerowPayloadSchema,
  createdWatercoursePayloadSchema,
  createdReferenceForFeature,
  saveCreatedArea,
  validateCreatedArea,
  withFixedBroadHabitat
} from './created-area-edit.js'
import {
  canRenameNow,
  DETAILS_ROUTE,
  retainedRefEditFields,
  retainedRefPayloadSchema,
  saveRetainedRef
} from './retained-ref-edit.js'
import {
  featureRetentionCategory,
  RETENTION_CREATED,
  RETENTION_ENHANCED
} from './retention.js'

const uploadType = HABITAT_UPLOAD_TYPES.postIntervention

// Feature-type discriminators returned by the PI feature endpoint.
const AREA_HABITAT_TYPE = 'habitat'
const HEDGEROW_TYPE = 'hedgerow'
const WATERCOURSE_TYPE = 'watercourse'
const TREE_TYPE = 'tree'
const CREATED_EDIT_TYPES = new Set([
  AREA_HABITAT_TYPE,
  TREE_TYPE,
  HEDGEROW_TYPE,
  WATERCOURSE_TYPE
])
// The CREATED_EDIT_KINDS entries an Enhanced tree, area habitat (BMD-1045),
// hedgerow (BMD-1046) and watercourse (BMD-1047) are edited as.
const ENHANCED_TREE_KIND = 'enhancedTree'
const ENHANCED_HABITAT_KIND = 'enhancedHabitat'
const ENHANCED_HEDGEROW_KIND = 'enhancedHedgerow'
const ENHANCED_WATERCOURSE_KIND = 'enhancedWatercourse'
const ENHANCED_KINDS_BY_TYPE = new Map([
  [TREE_TYPE, ENHANCED_TREE_KIND],
  [AREA_HABITAT_TYPE, ENHANCED_HABITAT_KIND],
  [HEDGEROW_TYPE, ENHANCED_HEDGEROW_KIND],
  [WATERCOURSE_TYPE, ENHANCED_WATERCOURSE_KIND]
])

/**
 * The feature as its edit kind reads it: an Enhanced tree whose file left its
 * setting blank takes its baseline one, as the backend reads it, and a
 * Created tree names no baseline condition. Its "View baseline details" link
 * is found from the feature as fetched, before this.
 *
 * @param {string} kindKey
 * @param {object} feature
 * @returns {object}
 */
function editableFeature(kindKey, feature) {
  return CREATED_EDIT_KINDS[kindKey].normaliseFeature?.(feature) ?? feature
}

/**
 * The CREATED_EDIT_KINDS entry a post-intervention feature's details page
 * edits it as: a Created area habitat, tree, hedgerow or watercourse its own
 * type's, and an Enhanced one its Enhanced kind. Null for a
 * feature whose page is read-only or only renames it.
 *
 * @param {string} type
 * @param {string|null} retentionCategory
 * @returns {string|null}
 */
function editKindOf(type, retentionCategory) {
  if (CREATED_EDIT_TYPES.has(type) && retentionCategory === RETENTION_CREATED) {
    return type
  }
  if (retentionCategory === RETENTION_ENHANCED) {
    return ENHANCED_KINDS_BY_TYPE.get(type) ?? null
  }
  return null
}

// The area habitat details templates, shared by vertical area habitats and
// individual trees: the single-section page, and the two-section page with
// time to target and difficulty.
const AREA_DETAILS_TEMPLATE = 'habitat-details/pi-habitat-details'

// Enhanced vertical habitats use the view-only layout. Created and Enhanced
// area habitats use the edit page (editKindOf); the area entry below is its
// read-only layout.
const ENHANCED_AREA_PAGE = {
  template: AREA_SECTIONS_TEMPLATE,
  buildViewModel: buildEnhancedAreaViewOnlyViewModel
}
const AREA_RETENTION_PAGES = new Map([[RETENTION_ENHANCED, ENHANCED_AREA_PAGE]])

// A vertical area habitat uses the area pages, view-only whatever its
// retention: it cannot be edited after intervention yet. A Created one shows
// its timing and difficulty, as a Created area habitat's edit page does.
const VERTICAL_RETENTION_PAGES = new Map([
  [RETENTION_ENHANCED, ENHANCED_AREA_PAGE],
  [
    RETENTION_CREATED,
    {
      template: AREA_SECTIONS_TEMPLATE,
      buildViewModel: buildCreatedAreaViewOnlyViewModel
    }
  ]
])

// An individual tree uses the area layout with its size class and number of
// trees. A Created or an Enhanced one gets the edit page (editKindOf), and a
// Retained one the reference form. An Enhanced one falls back to this
// view-only page, with its timing and difficulty, while the backend does not
// serve the tree enhancement reference.
const TREE_RETENTION_PAGES = new Map([
  [
    RETENTION_ENHANCED,
    {
      template: AREA_SECTIONS_TEMPLATE,
      buildViewModel: buildTreeSectionsViewOnlyViewModel
    }
  ]
])

// Created/Enhanced hedgerows also use a two-section layout, keyed by
// retention.
const HEDGEROW_RETENTION_PAGES = new Map([
  [
    RETENTION_ENHANCED,
    {
      template: 'habitat-details/pi-hedgerow-details-enhanced',
      buildViewModel: buildEnhancedHedgerowViewOnlyViewModel
    }
  ]
])

// Enhanced watercourses use a two-section layout keyed by retention.
const WATERCOURSE_RETENTION_PAGES = new Map([
  [
    RETENTION_ENHANCED,
    {
      template: 'habitat-details/pi-watercourse-details-enhanced',
      buildViewModel: buildEnhancedWatercourseViewOnlyViewModel
    }
  ]
])

// Feature types that swap in a retention-specific, two-section page for
// some retention categories rather than always using the single-list page.
const RETENTION_VIEW_ONLY_PAGES = new Map([
  [AREA_HABITAT_TYPE, AREA_RETENTION_PAGES],
  [VERTICAL_HABITAT_TYPE, VERTICAL_RETENTION_PAGES],
  [TREE_TYPE, TREE_RETENTION_PAGES],
  [HEDGEROW_TYPE, HEDGEROW_RETENTION_PAGES],
  [WATERCOURSE_TYPE, WATERCOURSE_RETENTION_PAGES]
])

// The read-only details page for each feature type. Each keeps its own
// template — they share chrome via layouts/pi-view-only-sections-page.njk and
// differ in the rows they show (BMD-845).
const AREA_VIEW_ONLY_PAGE = {
  template: AREA_DETAILS_TEMPLATE,
  buildViewModel: buildAreaViewOnlyViewModel
}

const VIEW_ONLY_PAGES = new Map([
  [AREA_HABITAT_TYPE, AREA_VIEW_ONLY_PAGE],
  [VERTICAL_HABITAT_TYPE, AREA_VIEW_ONLY_PAGE],
  [
    TREE_TYPE,
    {
      template: AREA_DETAILS_TEMPLATE,
      buildViewModel: buildRetainedTreeViewOnlyViewModel
    }
  ],
  [
    HEDGEROW_TYPE,
    {
      template: 'habitat-details/pi-hedgerow-details',
      buildViewModel: buildHedgerowViewOnlyViewModel
    }
  ],
  [
    WATERCOURSE_TYPE,
    {
      template: 'habitat-details/pi-watercourse-details',
      buildViewModel: buildWatercourseViewOnlyViewModel
    }
  ]
])

const UNSUPPORTED_BODY = pageErrorText('featureUnsupported').body

const DEFAULT_PROJECT_NAME = 'Project'

/**
 * @param {string} type
 * @param {string|null} retentionCategory
 */
function resolveViewOnlyPage(type, retentionCategory) {
  const retentionPage =
    RETENTION_VIEW_ONLY_PAGES.get(type)?.get(retentionCategory)
  return retentionPage ?? VIEW_ONLY_PAGES.get(type)
}

/**
 * A view model whose "View baseline details" link names this page in
 * returnUrl, so the baseline page's Back and Cancel come back here.
 *
 * @param {object} viewModel
 * @param {{ projectId: string, featureId: string, returnUrl?: string }} page
 * @returns {object}
 */
function withBaselineReturn(viewModel, { projectId, featureId, returnUrl }) {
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

function renderUnsupportedFeature(
  h,
  { projectId, projectName, type, returnUrl }
) {
  return h.view('habitat-details/pi-feature-unsupported', {
    pageTitle: PI_DETAILS_HEADING,
    heading: PI_DETAILS_HEADING,
    caption: projectName,
    body: UNSUPPORTED_BODY,
    backHref: postInterventionBackHref(projectId, type, returnUrl)
  })
}

async function loadCreationReferenceForFeature(kindKey, feature) {
  const kind = CREATED_EDIT_KINDS[kindKey]
  try {
    const reference = await kind.loadReference(feature)
    return createdReferenceForFeature(reference, feature)
  } catch (error) {
    if (
      kind.optionalReference &&
      error.output?.statusCode === statusCodes.notFound
    ) {
      return null
    }
    throw error
  }
}

/**
 * Render a Created area habitat, tree, hedgerow or watercourse, or an
 * Enhanced tree or area habitat: its edit page, or, for any but a Created
 * area habitat, its read-only page while the backend reference endpoint is
 * not deployed.
 */
async function renderCreatedFeature(
  h,
  {
    type,
    kindKey,
    fetched,
    project,
    projectId,
    featureId,
    projectName,
    returnUrl
  }
) {
  // The link is found from the feature as fetched: a legacy one with no
  // parent is matched on its baseline snapshot, which normalising can clear.
  const baselineFeatureId = baselineFeatureIdFor(project, type, fetched)
  const feature = editableFeature(kindKey, fetched)
  const kind = CREATED_EDIT_KINDS[kindKey]
  // The flags saved against the habitat, never ones worked out from values on
  // the page: they change only when a save works them out again.
  const flagTexts = postInterventionFlagTexts(fetched)
  const reference = await loadCreationReferenceForFeature(kindKey, feature)
  const thisPage = { projectId, featureId, returnUrl }
  if (!reference) {
    return h.view(kind.readOnlyTemplate, {
      ...withBaselineReturn(
        kind.buildBase(
          { ...feature, retentionCategory: featureRetentionCategory(feature) },
          {
            projectId,
            projectName,
            baselineFeatureId,
            serviceTemplate: isServiceTemplateProject(project)
          }
        ),
        thisPage
      ),
      flagTexts,
      backHref: postInterventionBackHref(projectId, type, returnUrl)
    })
  }
  return h.view('habitat-details/pi-habitat-details-created-edit', {
    ...withBaselineReturn(
      buildCreatedAreaEditViewModel(feature, reference, {
        projectId,
        projectName,
        baselineFeatureId,
        serviceTemplate: isServiceTemplateProject(project),
        returnUrl
      }),
      thisPage
    ),
    flagTexts
  })
}

/**
 * Render the details page for one post-intervention feature. A Created area
 * habitat, tree, hedgerow or watercourse gets its edit page (BMD-1048, BMD-1049, BMD-1050); a Retained area habitat, tree,
 * hedgerow or watercourse gets the reference form (BMD-1180), with `submittedRef` and
 * `refusal` set when a save of it was refused.
 *
 * @param {import('@hapi/hapi').Request} request
 * @param {import('@hapi/hapi').ResponseToolkit} h
 * @param {{ projectId: string, featureId: string, returnUrl?: string, submittedRef?: string, refusal?: { summary: string, inline: string } }} params
 */
async function renderDetailsPage(
  request,
  h,
  { projectId, featureId, returnUrl, submittedRef, refusal }
) {
  // The backend sends `baselineComment` with a Retained habitat only: the
  // comment saved on the baseline habitat it is joined to (BMD-1187). It
  // comes with the habitat, so it shows even when the project cannot be had.
  const [{ type, feature, baselineComment }, project] = await Promise.all([
    fetchFeature(request, uploadType, projectId, featureId),
    fetchProject(request, projectId)
  ])
  const projectName = project?.project?.name ?? DEFAULT_PROJECT_NAME

  // Normalise the retention category so a "1. Enhanced" list prefix, a
  // category stored under `baseline`, or a missing value resolves consistently
  // for every page.
  const retentionCategory = featureRetentionCategory(feature)
  const kindKey = editKindOf(type, retentionCategory)
  if (kindKey) {
    return renderCreatedFeature(h, {
      type,
      kindKey,
      fetched: feature,
      project,
      projectId,
      featureId,
      projectName,
      returnUrl
    })
  }
  const page = resolveViewOnlyPage(type, retentionCategory)
  if (!page) {
    // IGGIs and any new feature type without a view-only page.
    return renderUnsupportedFeature(h, {
      projectId,
      projectName,
      type,
      returnUrl
    })
  }
  const viewModel = page.buildViewModel(
    { ...feature, retentionCategory },
    {
      projectId,
      projectName,
      baselineFeatureId: baselineFeatureIdFor(project, type, feature),
      serviceTemplate: isServiceTemplateProject(project),
      baselineComment
    }
  )
  const backHref = postInterventionBackHref(projectId, type, returnUrl)
  const canRename = await canRenameNow(type, retentionCategory, {
    logger: request.logger
  })
  const refEditFields = canRename
    ? retainedRefEditFields({
        feature,
        projectId,
        featureId,
        returnUrl,
        cancelHref: backHref,
        submittedRef,
        refusal
      })
    : {}
  return h.view(page.template, {
    ...withBaselineReturn(viewModel, { projectId, featureId, returnUrl }),
    ...refEditFields,
    flagTexts: postInterventionFlagTexts(feature),
    backHref
  })
}

const getController = {
  options: {
    validate: {
      query: Joi.object({
        featureId: Joi.string().uuid().required(),
        projectId: Joi.string().uuid().required(),
        returnUrl: Joi.string().allow('').optional()
      })
    }
  },
  handler(request, h) {
    const { featureId, projectId, returnUrl } = request.query
    return renderDetailsPage(request, h, { projectId, featureId, returnUrl })
  }
}

const CREATED_PAYLOAD_SCHEMAS = {
  habitat: createdAreaPayloadSchema,
  tree: createdTreePayloadSchema,
  [ENHANCED_TREE_KIND]: createdAreaPayloadSchema,
  [ENHANCED_HABITAT_KIND]: createdAreaPayloadSchema,
  hedgerow: createdHedgerowPayloadSchema,
  [ENHANCED_HEDGEROW_KIND]: createdHedgerowPayloadSchema,
  watercourse: createdWatercoursePayloadSchema,
  [ENHANCED_WATERCOURSE_KIND]: createdWatercoursePayloadSchema
}

/**
 * Check a form's payload against its own schema, as a route's validation
 * would: an unexpected or missing field is a 400.
 */
function validatedPayload(schema, payload) {
  const { error, value } = schema.validate(payload)
  if (error) {
    throw Boom.badRequest(error.message)
  }
  return value
}

/**
 * Save Created area, tree, hedgerow or watercourse details
 * (BMD-1048/BMD-1049/BMD-1050), or an Enhanced tree's or area habitat's
 * (BMD-1045).
 */
async function saveCreatedDetails(
  request,
  h,
  { type, kindKey, fetched, payload }
) {
  const feature = editableFeature(kindKey, fetched)
  const kind = CREATED_EDIT_KINDS[kindKey]
  if (kind.hasBroadHabitat && !Object.hasOwn(payload, 'broadHabitat')) {
    throw Boom.badRequest('Broad habitat field is required for area edits')
  }
  const { projectId, returnUrl, ...posted } = validatedPayload(
    CREATED_PAYLOAD_SCHEMAS[kindKey],
    payload
  )
  const values = withFixedBroadHabitat(posted, kind)
  delete values.featureId
  const reference = await loadCreationReferenceForFeature(kindKey, feature)
  if (!reference) {
    throw Boom.serverUnavailable(
      `${kind.label} editing is temporarily unavailable`
    )
  }
  // Shows the page again with what the user chose, and why it was refused.
  const showRefused = async ({ errors = {}, refusal } = {}) => {
    const project = await fetchProject(request, projectId)
    return h.view('habitat-details/pi-habitat-details-created-edit', {
      ...withBaselineReturn(
        buildCreatedAreaEditViewModel(
          feature,
          reference,
          {
            projectId,
            projectName: project?.project?.name ?? DEFAULT_PROJECT_NAME,
            baselineFeatureId: baselineFeatureIdFor(project, type, fetched),
            serviceTemplate: isServiceTemplateProject(project),
            returnUrl,
            refusal
          },
          values,
          errors
        ),
        { projectId, featureId: feature.featureId, returnUrl }
      ),
      // The flags as saved: a refused save leaves them unchanged.
      flagTexts: postInterventionFlagTexts(fetched)
    })
  }
  const fieldErrors = validateCreatedArea(values, reference)
  if (Object.keys(fieldErrors).length) {
    return showRefused({ errors: fieldErrors })
  }
  try {
    await saveCreatedArea(request, values, kind, feature)
  } catch (err) {
    const refused = shownSaveRefusal(err, kind)
    if (!refused) {
      throw err
    }
    const response = await showRefused(refused.shown)
    return response.code(refused.statusCode)
  }
  return h.redirect(postInterventionBackHref(projectId, type, returnUrl))
}

/**
 * Save a Retained habitat's reference (BMD-1180). As on the baseline form, a
 * reference left as stored is neither checked nor sent: it may be one that
 * would not pass today, and the backend would trim or refuse it. A changed
 * one that is too long is refused here, asking the user to shorten it.
 */
async function saveRetainedReference(request, h, { type, feature, payload }) {
  const { projectId, featureId, habitatRef, returnUrl } = validatedPayload(
    retainedRefPayloadSchema,
    payload
  )
  if (isRefUnchanged(habitatRef, feature.ref)) {
    return h.redirect(postInterventionBackHref(projectId, type, returnUrl))
  }
  const showRefused = async (refusalToShow) => {
    const response = await renderDetailsPage(request, h, {
      projectId,
      featureId,
      returnUrl,
      submittedRef: habitatRef,
      refusal: refusalToShow
    })
    return response.code(statusCodes.badRequest)
  }

  const refusal = habitatRefRefusal(habitatRef)
  if (refusal) {
    return showRefused(refusal)
  }
  const saved = await saveRetainedRef(request, {
    projectId,
    featureId,
    ref: habitatRef
  })
  if (saved.refInUse) {
    return showRefused(HABITAT_REF_IN_USE_ERROR)
  }
  if (saved.refInvalid) {
    return showRefused(HABITAT_REF_ERROR)
  }
  if (saved.storedValueRefusal) {
    return showRefused(saved.storedValueRefusal)
  }
  return h.redirect(postInterventionBackHref(projectId, saved.type, returnUrl))
}

// Both editable post-intervention forms post here: the Created details
// (BMD-1048, BMD-1049, BMD-1050), also used for an Enhanced area (BMD-1045),
// and a Retained habitat's reference (BMD-1180). The habitat being
// saved decides which, and each form's payload is checked against its own
// schema. Every other details page is read-only.
const postController = {
  options: {
    validate: {
      payload: Joi.object({
        projectId: Joi.string().uuid().required(),
        featureId: Joi.string().uuid().required()
      }).unknown(true)
    }
  },
  async handler(request, h) {
    const { projectId, featureId } = request.payload
    const { type, feature } = await fetchFeature(
      request,
      uploadType,
      projectId,
      featureId
    )
    const retentionCategory = featureRetentionCategory(feature)
    const kindKey = editKindOf(type, retentionCategory)
    if (kindKey) {
      return saveCreatedDetails(request, h, {
        type,
        kindKey,
        fetched: feature,
        payload: request.payload
      })
    }
    if (await canRenameNow(type, retentionCategory, { strict: true })) {
      return saveRetainedReference(request, h, {
        type,
        feature,
        payload: request.payload
      })
    }
    throw Boom.notImplemented(
      'Saving this post-intervention feature is not implemented'
    )
  }
}

export { getController, postController }
