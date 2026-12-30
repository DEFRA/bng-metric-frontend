// The examples of the drop-out page, /error-file: the page a user sees when
// their file is refused. Each problem is shown with the errors the backend
// gave for one of bng-metric-harness's example GeoPackages (sample-errors.json,
// which record-sample-errors.mjs records, as `npm run content-editor --
// --record` does), so the page lays it out as a user would see it. A problem
// no example file shows gets made-up habitats.

import { existsSync, readFileSync } from 'node:fs'

import {
  dropoutCopy,
  namesRef
} from '../../src/server/error-file/dropout-copy.js'
import { snippet } from './error-text-fields.mjs'
import { SAMPLES_FILE } from './record-sample-errors.mjs'

const PAIR = 'PARCEL_OVERLAPS'
const TREE = /TREE/
const REFS = ['H3', 'H7', 'H12']
const UNLISTED = 2
// Where the made-up numbers of the second parcel of a pair start.
const OTHER_PARCEL = 20

/** A made-up error as the backend sends it, about one habitat or several. */
function madeUpError(code, several) {
  const copy = dropoutCopy.errors[code]
  const aboutHabitats = !copy || copy.bodySeveral || namesRef(copy.body)
  if (!aboutHabitats) {
    return { code, details: {} }
  }
  const refs = several ? REFS : REFS.slice(0, 1)
  const prefix = TREE.test(code) ? 'T' : 'H'
  const sample = refs.map((ref, index) =>
    code === PAIR
      ? {
          feature_ref_a: ref,
          fid_a: index * 2 + 1,
          feature_ref_b: `H${OTHER_PARCEL + index}`,
          fid_b: index * 2 + 2
        }
      : { feature_ref: ref.replace('H', prefix), fid: index + 1 }
  )
  return {
    code,
    details: {
      sample,
      count: several ? sample.length + UNLISTED : sample.length
    }
  }
}

const recorded = existsSync(SAMPLES_FILE)
  ? JSON.parse(readFileSync(SAMPLES_FILE, 'utf8'))
  : { files: {} }

/** How many habitats or layers an example file's errors with a code name. */
const howMany = (errors) =>
  errors.reduce(
    (total, error) =>
      total +
      Math.max(
        1,
        Number(error.details.count) || 0,
        error.details.sample?.length ?? 0
      ),
    0
  )

/**
 * The example file that shows a code best: the one naming the most habitats
 * or layers with it, so it can show several.
 */
function exampleFor(code) {
  let best = null
  for (const [file, errors] of Object.entries(recorded.files)) {
    const own = errors.filter((error) => error.code === code)
    if (own.length && (!best || howMany(own) > howMany(best.errors))) {
      best = { file, errors: own }
    }
  }
  return best
}

/** An error cut down to its first habitat. */
function onlyOne(error) {
  if (!Array.isArray(error.details.sample)) {
    return error
  }
  return {
    ...error,
    details: {
      ...error.details,
      sample: error.details.sample.slice(0, 1),
      count: 1
    }
  }
}

const REF_KEYS = ['ref', 'feature_ref', 'feature_ref_a', 'feature_ref_b']
const FID_KEYS = ['fid', 'fid_a', 'fid_b']

// How many habitats or layers a problem made about several names.
const SEVERAL = 3
const FID_STEP = 10

/** Every layer an example file's error names, as the backend names it. */
const recordedLayers = () => [
  ...new Set(
    Object.values(recorded.files)
      .flat()
      .map((error) => error.details.layer)
      .filter(Boolean)
  )
]

/**
 * An error about one habitat or layer, made about several. The backend gives
 * one error for each layer, so a layer's is the same error for other layers.
 * A habitat's is its habitat again, with other refs, so the layer or table it
 * names stays the example's.
 *
 * @returns {object[]} the errors
 */
function madeSeveral(error) {
  if (!Array.isArray(error.details.sample)) {
    const layers = [
      error.details.layer,
      ...recordedLayers().filter((layer) => layer !== error.details.layer)
    ].slice(0, SEVERAL)
    return layers.map((layer) => ({
      ...error,
      details: { ...error.details, layer }
    }))
  }
  const [first] = error.details.sample
  const sample = Array.from({ length: SEVERAL }, (_, copy) => {
    const habitat = { ...first }
    for (const key of REF_KEYS.filter((k) => habitat[k])) {
      habitat[key] = copy ? `${habitat[key]}-${copy + 1}` : habitat[key]
    }
    for (const key of FID_KEYS.filter((k) => habitat[k] != null)) {
      habitat[key] = String(Number(habitat[key]) + copy * FID_STEP)
    }
    return habitat
  })
  return [
    {
      ...error,
      details: { ...error.details, sample, count: sample.length + UNLISTED }
    }
  ]
}

/**
 * The errors the page shows for one problem, about one habitat or several,
 * and the example file they come from, if any.
 *
 * @returns {{ errors: object[], file: string | null }}
 */
export function problemErrors(code, several) {
  const example = exampleFor(code)
  if (!example) {
    return { errors: [madeUpError(code, several)], file: null }
  }
  if (!several) {
    return { errors: [onlyOne(example.errors[0])], file: example.file }
  }
  const [first] = example.errors
  const one =
    example.errors.length === 1 && (first.details.sample?.length ?? 1) === 1
  return {
    errors: one ? madeSeveral(first) : example.errors,
    file: example.file
  }
}

/**
 * The example file with the most kinds of problem, for the page with several:
 * its errors as recorded, or each cut down to one habitat.
 */
export function severalProblems(several) {
  const kinds = (errors) => new Set(errors.map((error) => error.code)).size
  const [file, errors] = Object.entries(recorded.files).reduce(
    (best, entry) => (kinds(entry[1]) > kinds(best[1]) ? entry : best),
    [null, []]
  )
  return { errors: several ? errors : errors.map(onlyOne), file }
}

const codesWhere = (test) =>
  Object.keys(dropoutCopy.errors).filter((code) =>
    test(dropoutCopy.errors[code])
  )

/** The first problem of a kind, as its example file shows it. */
const firstWhere = (test) => (several) =>
  problemErrors(codesWhere(test)[0], several)

const PAGE_LAYOUTS = 'How the page is laid out'
const LAYOUTS = {
  'Several problems': severalProblems,
  'A problem that makes the project ineligible': firstWhere(
    (copy) => copy.kind === 'eligibility'
  ),
  'A problem with the service': firstWhere((copy) => copy.title),
  'A problem with no words yet': () => ({
    errors: [{ code: 'A_NEW_BACKEND_CODE', details: {} }],
    file: null
  }),
  'Opened with no problems to show': () => ({ errors: [], file: null }),
  'Habitats that share a name': () => ({ errors: namesakes(), file: null })
}

/** Habitats told apart by all the page can say: layer, stage and fid. */
function namesakes() {
  const [code] = codesWhere((copy) => copy.bodySeveral)
  const layers = Object.keys(dropoutCopy.layers)
  const habitat = (layer, fid) => ({ feature_ref: 'H1', layer, fid })
  const error = (sample, stage) => ({
    code,
    stage,
    details: { sample, count: sample.length }
  })
  return [
    ...Object.keys(dropoutCopy.stages).map((stage) =>
      error(
        layers.map((layer) => habitat(layer, 1)),
        stage
      )
    ),
    error(
      [habitat(layers[0], 2), habitat(layers[0], OTHER_PARCEL)],
      'baseline'
    ),
    // One with no reference, one with only its place in the file, and one
    // with neither.
    {
      code: 'TREES_OUTSIDE_REDLINE',
      details: { sample: [{ fid: 1 }, { idx: 2 }], count: 2 }
    },
    {
      code,
      details: { sample: [{ fid: 1 }, { idx: 2 }], count: 2 }
    },
    {
      code: PAIR,
      details: {
        sample: [
          ...[1, 2].map((copy) => ({
            feature_ref_a: 'H1',
            fid_a: copy,
            feature_ref_b: 'H2',
            fid_b: copy + OTHER_PARCEL
          })),
          // One parcel of a pair that nothing names.
          { feature_ref_a: 'H3' }
        ],
        count: 3
      }
    }
  ]
}

/** What each state of the page shows. */
const picks = {
  ...LAYOUTS,
  ...Object.fromEntries(
    Object.keys(dropoutCopy.errors).map((code) => [
      code,
      (several) => problemErrors(code, several)
    ])
  )
}

const EXAMPLE_PROJECT = '00000000-0000-4000-8000-000000000001'
const ONE = 'One'
const SEVERAL_HABITATS = 'Several'

/** The page a user is sent to when their file is refused for these errors. */
const refusedFor = (errors) => ({
  url: '/error-file',
  session: {
    baselineValidationErrors: errors,
    baselineValidationErrorsProjectId: EXAMPLE_PROJECT
  }
})

/** Where a state's errors come from, said above the page. */
function sourceNote(name) {
  const { file, errors } = picks[name](true)
  if (file) {
    return `Errors the backend gave for the example file ${file}`
  }
  return errors.length
    ? 'No example file shows this problem: the habitats are made up'
    : null
}

export const fileRefusedView = {
  title: 'File refused',
  route: '/error-file, when an uploaded file is refused',
  contents: [],
  stateLabel: 'Problem shown',
  manyStates: true,
  toggle: { label: 'Habitats affected', values: [ONE, SEVERAL_HABITATS] },
  states: Object.fromEntries(
    Object.entries(picks).map(([name, pick]) => [
      name,
      (toggle) => refusedFor(pick(toggle === SEVERAL_HABITATS).errors)
    ])
  ),
  // Each problem is named by its words, under its section heading.
  describeState: (name, { upload }) => {
    const note = sourceNote(name)
    if (Object.hasOwn(LAYOUTS, name)) {
      return { label: name, group: PAGE_LAYOUTS, note }
    }
    const { body, subheading } = upload.errors[name]
    return { label: `${snippet(body)} (${name})`, group: subheading, note }
  }
}
