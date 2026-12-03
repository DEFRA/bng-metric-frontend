import Joi from 'joi'
import { load } from 'js-yaml'

import { errorText } from '../common/error-text/error-text.js'
import {
  logErrorTextWarnings,
  shownWordingField
} from '../common/error-text/wording.js'

// The drop-out page's copy is the upload section of error-text.yaml, where
// product, BAs and UCD review every error message the service shows. This
// module checks that section's shape, so a slip in an edit fails the tests and
// the server's start rather than a user's page, and fills in the {values} it
// names.

/** The link targets a sentence can name, as [link text](target). */
export const LINK_TARGETS = Object.freeze({
  UPLOAD: 'upload',
  METRIC_TOOL: 'metric-tool'
})

/** The kinds of problem that are not the user's to fix in the file. */
export const PROBLEM_KIND = Object.freeze({
  ELIGIBILITY: 'eligibility',
  SERVICE_FAULT: 'service-fault'
})

/** The value a body names the habitat, layer or pair of parcels by. */
export const REF = 'ref'
// The one detail value, besides the habitat, that an error's words can name:
// the feature limit the backend applied (VALIDATION_MAX_FEATURE_COUNT).
export const MAX_FEATURE_COUNT = 'maxFeatureCount'

const PLACEHOLDER_PATTERN = /\{(\w+)\}/g

// Not trimmed: a name's part keeps the space that joins it to the last.
const text = Joi.string().pattern(/\S/)
const options = Joi.alternatives(text, Joi.array().items(text).min(1))

function placeholdersIn(template) {
  return [...String(template).matchAll(PLACEHOLDER_PATTERN)].map(
    ([, name]) => name
  )
}

/** A body names {ref} and nothing else; a body for several names nothing. */
function namesOnly(allowed) {
  return (value, helpers) =>
    placeholdersIn(value).every((name) => allowed.includes(name))
      ? value
      : helpers.error('any.invalid')
}

/**
 * A body that names {ref} is worded for one habitat, so it needs words for
 * several too: the page lists them under those.
 */
function wordedForSeveral(entry, helpers) {
  return placeholdersIn(entry.body).includes(REF) && !entry.bodySeveral
    ? helpers.error('any.invalid')
    : entry
}

const errorEntry = Joi.object({
  wording: shownWordingField,
  title: text,
  kind: Joi.string().valid(...Object.values(PROBLEM_KIND)),
  subheading: text.required(),
  body: text.custom(namesOnly([REF, MAX_FEATURE_COUNT])).required(),
  bodySeveral: text.custom(namesOnly([]))
}).custom(wordedForSeveral)

// Every key the page reads, so renaming or removing one fails here rather
// than on a user's page.
const required = (...keys) =>
  Joi.object(Object.fromEntries(keys.map((key) => [key, text.required()])))

const pageSchema = required(
  'title',
  'intro',
  'introSeveral',
  'back',
  'more',
  'opensInNewTab',
  'noErrorsHeading',
  'noErrorsBody'
)

const copySchema = Joi.object({
  page: pageSchema.required(),
  links: Joi.object({
    [LINK_TARGETS.METRIC_TOOL]: Joi.string().uri().required()
  }).required(),
  fileProblem: Joi.object({
    wording: shownWordingField,
    body: text.custom(namesOnly([])).required()
  }).required(),
  names: Joi.object({
    feature: options.required(),
    tree: options.required(),
    pair: text.required(),
    qualified: text.required(),
    fid: text.required(),
    fids: text.required()
  }).required(),
  layers: Joi.object().pattern(Joi.string(), text).required(),
  stages: Joi.object().pattern(Joi.string(), text).required(),
  errors: Joi.object()
    .pattern(Joi.string().pattern(/^[A-Z][A-Z0-9_]*$/), errorEntry)
    .required()
})

/**
 * Check the drop-out page's copy: the upload section, as read from the file.
 * Exported so the error message export refuses a file the server would.
 *
 * @param {Record<string, any>} section
 */
export function checkDropoutCopy(section) {
  const { value, error, warning } = copySchema.validate(section, {
    abortEarly: false
  })
  if (error) {
    throw new Error(
      `error-text.yaml's upload section is not valid: ${error.message}`
    )
  }
  logErrorTextWarnings(warning, 'upload')
  return value
}

/**
 * Read and check the drop-out page's copy: the upload section, as YAML.
 * Exported so a test can feed it a broken one.
 *
 * @param {string} source - YAML text
 */
export function parseDropoutCopy(source) {
  return checkDropoutCopy(load(source))
}

export const dropoutCopy = checkDropoutCopy(errorText.upload)

function isKnown(value) {
  return value != null && value !== ''
}

/** Whether every {value} `template` names is known. */
export function hasValues(template, values = {}) {
  return placeholdersIn(template).every((name) => isKnown(values[name]))
}

/**
 * `template` with each {value} filled in from `values`; a value not given
 * leaves nothing in its place.
 */
export function fill(template, values = {}) {
  return template.replaceAll(PLACEHOLDER_PATTERN, (_, name) =>
    isKnown(values[name]) ? String(values[name]) : ''
  )
}

/** The first of `templates` whose values are all known, filled in. */
export function firstKnown(templates, values = {}) {
  const list = [templates].flat()
  return fill(list.find((t) => hasValues(t, values)) ?? list.at(-1), values)
}

/**
 * A layer as the page names it (the copy's layers), or as the backend names
 * it when the copy does not.
 *
 * @param {string} layer the backend's layer, such as "hedgerows"
 */
export function layerName(layer) {
  return Object.hasOwn(dropoutCopy.layers, layer)
    ? dropoutCopy.layers[layer]
    : layer
}

/**
 * A BNG Service template stage as the page names it (the copy's stages), or
 * as the backend names it when the copy does not.
 *
 * @param {string} stage the backend's stage, such as "post-intervention"
 */
export function stageName(stage) {
  return Object.hasOwn(dropoutCopy.stages, stage)
    ? dropoutCopy.stages[stage]
    : stage
}

/** Whether a body names the one habitat it is about. */
export function namesRef(template) {
  return placeholdersIn(template).includes(REF)
}

export { splitLink } from '../common/error-text/links.js'

/** The copy for an error code, or null when the file has none. */
export function errorCopy(code) {
  return Object.hasOwn(dropoutCopy.errors, code ?? '')
    ? dropoutCopy.errors[code]
    : null
}
