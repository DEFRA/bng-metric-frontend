import { HABITAT_UPLOAD_TYPES } from '../common/helpers/habitat-upload-types.js'
import {
  LINK_TARGETS,
  MAX_FEATURE_COUNT,
  PROBLEM_KIND,
  REF,
  dropoutCopy,
  errorCopy,
  fill,
  firstKnown,
  hasValues,
  layerName,
  namesRef,
  stageName,
  splitLink
} from './dropout-copy.js'

// The drop-out page (BMD-1110): the problems that refused a file, each worded
// by its entry in the upload section of common/error-text/error-text.yaml,
// grouped under their subheadings. This module works out what each problem is
// about, from the habitats or layer the backend names in its details, and
// lays the page out.

const { names, page } = dropoutCopy

// A parcel that escapes the red line is reported twice: as the parcel, and as
// the slivers of land outside it. The page names the parcel.
const PARCELS_OUTSIDE = 'AREA_PARCELS_OUTSIDE_REDLINE'
const SLIVERS_OUTSIDE = 'SLIVERS_OUTSIDE_REDLINE'
// Two overlapping parcels, named as a pair.
const OVERLAPS = 'PARCEL_OVERLAPS'
// A sliver is a piece of land, not a habitat, so it has no name.
const UNNAMED = new Set([SLIVERS_OUTSIDE])
// Problems about BNG Service template trees, named by the trees' Habitat Ref.
const TREE_CODES = new Set([
  'TREES_OUTSIDE_REDLINE',
  'TREE_COUNT_NOT_WHOLE',
  'TREE_NOT_ENHANCEABLE',
  'STAGED_TREE_DEGRADE_NOT_VALID',
  'STAGED_TREE_RECORDED_TWICE',
  'STAGED_TREE_CHILDREN_TOO_MANY'
])

function known(value) {
  return value == null || value === '' ? null : String(value)
}

// How a habitat is named: by its ref, fid or position. The backend calls the
// ref feature_ref, or ref for a BNG Service template table's row, or gives
// every habitat sharing one as refs.
function habitatName(s, templates = names.feature, suffix = '') {
  const refs = Array.isArray(s?.refs) ? s.refs.filter(Boolean).join(', ') : ''
  return firstKnown(templates, {
    featureRef:
      known(s?.[`feature_ref${suffix}`]) ?? known(s?.ref) ?? known(refs),
    fid: known(s?.[`fid${suffix}`]),
    idx: s?.[`idx${suffix}`]
  })
}

// Whether the backend gives anything to name a habitat by, on the side of a
// pair `suffix` names. One with nothing is counted, not named: two of them
// would otherwise share the name "a feature" and be taken for one.
function identified(s, suffix = '') {
  const values = [`feature_ref${suffix}`, `fid${suffix}`, `idx${suffix}`].map(
    (key) => s?.[key]
  )
  if (!suffix) {
    values.push(s?.ref, Array.isArray(s?.refs) ? s.refs.find(Boolean) : null)
  }
  return values.some((value) => known(value) !== null)
}

function sampleName(code, s) {
  if (UNNAMED.has(code)) {
    return null
  }
  if (code === OVERLAPS) {
    if (!identified(s, '_a') && !identified(s, '_b')) {
      return null
    }
    return fill(names.pair, {
      a: habitatName(s, names.feature, '_a'),
      b: habitatName(s, names.feature, '_b')
    })
  }
  if (!identified(s)) {
    return null
  }
  return habitatName(s, TREE_CODES.has(code) ? names.tree : names.feature)
}

// What one error names: the habitats in its sample, each with the layer or
// table it is in and its fid, and how many more its count says it leaves
// out, or the one layer or table it is about.
function namedBy(error) {
  const details = error.details ?? {}
  if (Array.isArray(details.sample)) {
    const count = Number(details.count)
    return {
      named: details.sample.map((s) => ({
        name: sampleName(error.code, s),
        layer: known(s?.layer) ?? known(s?.table),
        stage: known(error.stage),
        ...identityOf(error.code, s)
      })),
      unlisted: Number.isFinite(count)
        ? Math.max(0, count - details.sample.length)
        : 0
    }
  }
  const layer = known(details.layer)
  const name = layer ? layerName(String(layer)) : known(details.table)
  // How many rows, when the backend says how many but not which.
  const rows = Number(details.rowCount)
  return {
    named: [{ name, layer: null, stage: known(error.stage), id: null }],
    unlisted: Number.isInteger(rows) && rows > 1 ? rows - 1 : 0
  }
}

// What tells a habitat apart from another of the same name: its fid, or its
// position when it has none. A pair of overlapping parcels is told apart by
// both of its parcels'. `which` is how the page says it, when it can.
function identityOf(code, s) {
  if (code === OVERLAPS) {
    const a = known(s?.fid_a)
    const b = known(s?.fid_b)
    return {
      id: `${a ?? known(s?.idx_a)}/${b ?? known(s?.idx_b)}`,
      which: a && b ? fill(dropoutCopy.names.fids, { fidA: a, fidB: b }) : null
    }
  }
  const fid = known(s?.fid)
  return {
    id: fid ?? known(s?.idx),
    which: fid ? fill(dropoutCopy.names.fid, { fid }) : null
  }
}

function sameHabitat(a, b) {
  return (
    a.name === b.name &&
    a.layer === b.layer &&
    a.stage === b.stage &&
    a.id === b.id
  )
}

// Each habitat's name, told apart from another of the same name: by its
// layer, as a fid repeats from layer to layer, by its stage, as a BNG
// Service template upload's Baseline and Post-Intervention tables share refs
// and fids, or by its fid, as a ref can repeat within a layer.
function distinctNames(habitats) {
  return habitats.map((habitat) => {
    const namesakes = habitats.filter((other) => other.name === habitat.name)
    if (namesakes.length === 1) {
      return habitat.name
    }
    const where = namesakes.some((other) => other.layer !== habitat.layer)
      ? layerName(habitat.layer)
      : null
    const when = namesakes.some((other) => other.stage !== habitat.stage)
      ? stageName(habitat.stage)
      : null
    // The fid only when the layer and stage do not tell them apart.
    const twin = namesakes.some(
      (other) =>
        other !== habitat &&
        other.layer === habitat.layer &&
        other.stage === habitat.stage
    )
    const which = twin && habitat.which !== habitat.name ? habitat.which : null
    const qualifier = [where, when, which].filter(Boolean).join(', ')
    return qualifier
      ? fill(dropoutCopy.names.qualified, { name: habitat.name, qualifier })
      : habitat.name
  })
}

// Add one error's habitats and counts to its code's problem. An error that
// names only habitats already named, each at the same stage, is the same one
// reported again, so its counts are not added to the ones before. A habitat
// named at another stage is a different one.
function addError(problem, error) {
  const { named, unlisted } = namedBy(error)
  // Only habitats from an earlier error are the same ones again: two samples
  // of one error are two habitats, even with nothing to tell them apart, as
  // when the backend names neither's layer.
  const earlier = [...problem.habitats]
  let unnamed = 0
  let fresh = 0
  for (const habitat of named) {
    if (!habitat.name) {
      unnamed += 1
      continue
    }
    if (!earlier.some((seen) => sameHabitat(seen, habitat))) {
      problem.habitats.push(habitat)
      fresh += 1
    }
  }
  if (fresh === 0 && named.length > unnamed) {
    problem.unnamed = Math.max(problem.unnamed, unnamed)
    problem.unlisted = Math.max(problem.unlisted, unlisted)
  } else {
    problem.unnamed += unnamed
    problem.unlisted += unlisted
  }
}

// The values from an error's details that its words can name, as the page
// shows them.
function detailValues(details) {
  const limit = details?.maxFeatureCount
  return limit != null && Number.isFinite(Number(limit))
    ? { [MAX_FEATURE_COUNT]: Number(limit).toLocaleString('en-GB') }
    : {}
}

/**
 * The page's problems: each code once, as the backend can report one at each
 * stage, or once for each layer, naming every habitat or layer of them all. A
 * habitat is the same one when its name, layer, stage and fid are.
 */
function problemsOf(errors) {
  const byCode = new Map()
  for (const error of errors) {
    const problem = byCode.get(error.code) ?? {
      code: error.code,
      habitats: [],
      unnamed: 0,
      unlisted: 0,
      values: detailValues(error.details)
    }
    addError(problem, error)
    byCode.set(error.code, problem)
  }
  // How many it is about: each it names, each it could not name, and each it
  // left out. A problem about nothing in particular is about one thing.
  return [...byCode.values()].map(({ habitats, ...problem }) => ({
    ...problem,
    names: distinctNames(habitats),
    count: Math.max(1, habitats.length + problem.unnamed + problem.unlisted),
    copy: errorCopy(problem.code)
  }))
}

// A new-tab link's text, saying that it opens in a new tab: inside the
// text's own closing bracket, after a dash, so the link never has two pairs
// of brackets; or in brackets of its own.
export function newTabText(text) {
  return text.endsWith(')')
    ? `${text.slice(0, -1)} - ${page.opensInNewTab})`
    : `${text} (${page.opensInNewTab})`
}

// A sentence as the template shows it: the words around its one link, if it
// has one, with the link's address. A link back to upload with nowhere to go
// is shown as words.
function sentence(template, values, uploadHref) {
  const { before, linkText, target, after } = splitLink(template)
  const parts = { before: fill(before, values) }
  if (linkText === undefined) {
    return parts
  }
  if (target === LINK_TARGETS.METRIC_TOOL) {
    parts.link = {
      text: newTabText(fill(linkText, values)),
      href: dropoutCopy.links[LINK_TARGETS.METRIC_TOOL],
      newTab: true
    }
  } else if (uploadHref) {
    parts.link = { text: fill(linkText, values), href: uploadHref }
  } else {
    parts.before += fill(linkText, values) + fill(after, values)
    return parts
  }
  parts.after = fill(after, values)
  return parts
}

// The sentence and the habitats listed below it. A body naming {ref} is for
// one habitat; one about several uses the words for several and lists them. A
// body that names no {ref} still lists what the problem is about.
function wordingOf(copy, habitatNames, several) {
  if (!namesRef(copy.body)) {
    const template = several && copy.bodySeveral ? copy.bodySeveral : copy.body
    return { template, items: habitatNames }
  }
  if (several || !habitatNames[0]) {
    return { template: copy.bodySeveral, items: habitatNames }
  }
  return { template: copy.body, items: [] }
}

// What the page shows for one problem: its sentence, and the habitats it lists
// below it.
function problemView(problem, uploadHref) {
  const copy = problem.copy ?? dropoutCopy.fileProblem
  // One pair of overlapping parcels is one problem, named in the sentence as
  // a pair: "Parcels H003 and H007 are overlapping."
  const several = problem.count > 1 || problem.names.length > 1
  const [only] = problem.names
  const wording = wordingOf(copy, problem.names, several)
  // A value the backend did not send would leave a gap in the sentence, so
  // the page says the file has a problem instead.
  // {ref} is filled in below, so only the backend's values are checked.
  const { template, items } = hasValues(wording.template, {
    ...problem.values,
    [REF]: REF
  })
    ? wording
    : { template: dropoutCopy.fileProblem.body, items: wording.items }
  // Each habitat it lists no name for, whether left out of the sample or
  // with nothing to name it by.
  const more = items.length > 0 ? problem.unlisted + problem.unnamed : 0
  return {
    text: sentence(template, { ...problem.values, [REF]: only }, uploadHref),
    items,
    more: more > 0 ? fill(page.more, { count: more }) : null
  }
}

/**
 * The problems under each subheading, in the order the backend found them,
 * each said once.
 */
function sectionsOf(problems, uploadHref) {
  const sections = new Map()
  for (const problem of problems) {
    const heading = problem.copy?.subheading ?? null
    const section = sections.get(heading) ?? { heading, problems: [] }
    const view = problemView(problem, uploadHref)
    const key = JSON.stringify(view)
    if (!section.problems.some((shown) => JSON.stringify(shown) === key)) {
      section.problems.push(view)
    }
    sections.set(heading, section)
  }
  return [...sections.values()]
}

function isKind(kind) {
  return (problem) => problem.copy?.kind === kind
}

/**
 * The drop-out page for a file's problems: its H1, the line above the
 * problems, and the problems in sections by subheading.
 *
 * @param {Array<{ code: string, details?: object }>} errors - from the backend
 * @param {string | null} uploadHref - the upload page, when there is one
 */
export function dropoutPage(errors, uploadHref) {
  const reported = errors.some((error) => error.code === PARCELS_OUTSIDE)
    ? errors.filter((error) => error.code !== SLIVERS_OUTSIDE)
    : errors
  let problems = problemsOf(reported)
  // A project this service cannot calculate yet: nothing else in the file
  // matters until it can.
  const eligibility = problems.filter(isKind(PROBLEM_KIND.ELIGIBILITY))
  if (eligibility.length > 0) {
    problems = eligibility
  }
  if (problems.length === 0) {
    return null
  }
  const sections = sectionsOf(problems, uploadHref)
  const shown = sections.flatMap((section) => section.problems).length
  const userToFix = problems.some((problem) => !problem.copy?.kind)
  const intro = shown > 1 ? page.introSeveral : page.intro
  // Only a service fault has a title, and each comes alone: the backend
  // answers SIZING_FAILED, VALIDATION_BUSY and VALIDATION_UNAVAILABLE with no
  // other error, and the frontend makes VALIDATION_FAILED only when there are
  // none. So a service H1 never shows with the intro to fix the file.
  return {
    h1:
      problems.find((problem) => problem.copy?.title)?.copy.title ?? page.title,
    intro: userToFix ? sentence(intro, {}, uploadHref) : null,
    sections
  }
}

function resolveUploadContext(request) {
  const requestedUploadType = request.yar.get('validationUploadType')
  const uploadType =
    requestedUploadType === HABITAT_UPLOAD_TYPES.postIntervention.key
      ? HABITAT_UPLOAD_TYPES.postIntervention
      : HABITAT_UPLOAD_TYPES.baseline
  const validationErrors =
    request.yar.get(uploadType.validationErrorsSessionKey) ?? []
  const projectId =
    request.yar.get(uploadType.validationErrorsProjectIdSessionKey) ?? null
  return { uploadType, validationErrors, projectId }
}

export const invalidFileController = {
  handler(request, h) {
    const { uploadType, validationErrors, projectId } =
      resolveUploadContext(request)

    // Errors are one-shot — clear them so a refresh or back-nav doesn't
    // resurrect a stale rejection.
    for (const type of Object.values(HABITAT_UPLOAD_TYPES)) {
      request.yar.clear(type.validationErrorsSessionKey)
      request.yar.clear(type.validationErrorsProjectIdSessionKey)
    }
    request.yar.clear(uploadType.validationUploadTypeSessionKey)

    const uploadHref = projectId
      ? `/projects/${projectId}/${uploadType.uploadRoute}`
      : null
    const dropout = dropoutPage(validationErrors, uploadHref)

    return h.view('error-file/index', {
      pageTitle: dropout?.h1 ?? page.noErrorsHeading,
      page,
      dropout,
      backHref: uploadHref ?? '/'
    })
  }
}
