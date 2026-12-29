import { readFileSync } from 'node:fs'
import path from 'node:path'

/**
 * Projects uploaded in the BNG Service template, as `GET /projects/{id}`
 * returns them (BMD-1086). See README.md for where each comes from.
 */
const SERVICE_TEMPLATE_PROJECTS = Object.freeze({
  /** The harness's default site: both stages, linked to their parents. */
  twoStages: 'two-stages.json',
  /** The default site's baseline-stage file: no post-intervention document. */
  baselineOnly: 'baseline-only.json',
  /** A degraded watercourse whose advance the backend clears, saved Incomplete. */
  watercourseAdvanceIncomplete: 'watercourse-advance-incomplete.json'
})

const cache = new Map()

/**
 * A fresh copy of one fixture's response body, so a test can change it.
 *
 * @param {keyof typeof SERVICE_TEMPLATE_PROJECTS} name
 * @returns {object} the `GET /projects/{id}` body: the document is `.project`
 */
function serviceTemplateProject(name) {
  const file = SERVICE_TEMPLATE_PROJECTS[name]
  if (!file) {
    throw new Error(`No service-template project fixture named ${name}`)
  }
  if (!cache.has(file)) {
    cache.set(
      file,
      JSON.parse(readFileSync(path.join(import.meta.dirname, file), 'utf-8'))
    )
  }
  return structuredClone(cache.get(file))
}

// What the backend works out for a post-intervention feature it can price:
// an Incomplete feature holds each of these as null...
const WORKED_OUT_VALUES = Object.freeze([
  'advanceOrDelay',
  'conditionScore',
  'difficulty',
  'difficultyMultiplier',
  'distinctiveness',
  'distinctivenessScore',
  'finalTimeToTargetCondition',
  'standardDifficulty',
  'standardTimeToTargetCondition',
  'timeMultiplier'
])
// ...and leaves these off. The real Incomplete save in
// watercourse-advance-incomplete.json (R005) has this shape; index.test.js
// holds the helper to it.
const PRICED_ONLY_VALUES = Object.freeze([
  'riparianEncroachmentMultiplier',
  'strategicSignificanceCategory',
  'strategicSignificanceScore',
  'waterEncroachmentMultiplier'
])

/**
 * A post-intervention feature as the backend saves one it cannot price:
 * Incomplete, with no units and none of the values it works out, but the
 * ones its file gave it, its advance and delay included. Changes `feature`
 * in place, on a copy from `serviceTemplateProject`.
 *
 * @param {object} feature
 * @returns {object} the same feature
 */
function asIncomplete(feature) {
  feature.status = 'Incomplete'
  feature.units = null
  const workedOut = Object.keys(feature.proposed).filter((key) =>
    WORKED_OUT_VALUES.includes(key)
  )
  for (const key of workedOut) {
    feature.proposed[key] = null
  }
  for (const key of PRICED_ONLY_VALUES) {
    delete feature.proposed[key]
  }
  return feature
}

export { SERVICE_TEMPLATE_PROJECTS, asIncomplete, serviceTemplateProject }
