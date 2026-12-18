// SPIKE: the drop-out page's words (the upload section of error-text.yaml) as
// one more page of fields in the content editor: the page's own words, each
// section heading once, and each problem's words.
//
// A section heading is repeated in the file on every problem under it. The
// editor shows it once, and writes it to every one, so that editing it cannot
// split a section in two.
//
// The page is drawn by the service's own code (dropoutPage in
// error-file/controller.js), from errors shaped as the backend sends them, so
// it lays out the problems as a user would see them.

import { dropoutCopy } from '../../src/server/error-file/dropout-copy.js'
import { dropoutPage } from '../../src/server/error-file/controller.js'
import { readErrorText, writeErrorText } from './error-text-file.mjs'

export const UPLOAD_ERRORS_ID = 'upload-errors'

const SEPARATOR = '__'
const BRACES = /\{(\w+)\}/g
const SNIPPET_LENGTH = 60

const PAGE_FIELDS = {
  title: 'Page heading',
  intro: 'Line above the problems, for one',
  introSeveral: 'Line above the problems, for several',
  more: 'Last bullet, for habitats not listed',
  back: 'Back link',
  opensInNewTab: 'Said in a link that opens in a new tab',
  noErrorsHeading: 'Heading, when opened with no problems to show',
  noErrorsBody: 'Words, when opened with no problems to show'
}
// The page's words that can hold a link.
const LINKED = new Set(['intro', 'introSeveral', 'noErrorsBody'])
const LINK_HINT =
  'One link can go here: [link text](upload) goes back to the upload page, [link text](metric-tool) to the metric tool.'

const placeholdersOf = (text) => [
  ...new Set([...text.matchAll(BRACES)].map((m) => m[1]))
]

/** A field for some words of the file. */
function wordsField(label, text, group, extra = {}) {
  const placeholders = placeholdersOf(text)
  const field = {
    label,
    text,
    group,
    links: true,
    hint: LINK_HINT,
    ...(placeholders.length ? { placeholders } : {}),
    ...extra
  }
  if (field.hint === undefined) {
    delete field.hint
  }
  return field
}

/** The start of a problem's words, to name it in a list. */
export function snippet(text) {
  const words = text.replaceAll(/\[([^\]]*)\]\([^)]*\)/g, '$1')
  return words.length > SNIPPET_LENGTH
    ? `${words.slice(0, SNIPPET_LENGTH).trimEnd()}…`
    : words
}

// The codes under each section heading, by the heading's field, worked out
// once from the file, as the editor keeps a heading's field while it is
// edited.
let headings = new Map()

/** Which section heading field each code is under. */
export const headingOf = (code) =>
  [...headings].find(([, codes]) => codes.includes(code))?.[0]

/** The codes the file has words for, in the file's order. */
export const uploadCodes = () => [...headings.values()].flat()

/**
 * The upload section as a content page.
 */
export function loadUploadErrors() {
  const { upload } = readErrorText()
  headings = new Map()
  const fields = {}
  for (const [key, label] of Object.entries(PAGE_FIELDS)) {
    fields[`page${SEPARATOR}${key}`] = wordsField(
      label,
      upload.page[key],
      'The page',
      LINKED.has(key) ? {} : { links: false, hint: undefined }
    )
  }
  fields[`fileProblem${SEPARATOR}body`] = wordsField(
    'Words',
    upload.fileProblem.body,
    'A problem with no words of its own yet',
    {
      hint: `Shown for a problem the backend added after this file. ${LINK_HINT}`
    }
  )
  const byHeading = new Map()
  for (const [code, entry] of Object.entries(upload.errors)) {
    byHeading.set(entry.subheading, [
      ...(byHeading.get(entry.subheading) ?? []),
      code
    ])
  }
  ;[...byHeading].forEach(([text, codes], index) => {
    const key = `heading${SEPARATOR}${index + 1}`
    headings.set(key, codes)
    fields[key] = {
      label: 'Section heading',
      text,
      group: 'Section headings',
      hint:
        codes.length > 1
          ? `Over ${codes.length} problems: changing it changes the heading for each of them.`
          : 'Over 1 problem.'
    }
  })
  for (const [code, entry] of Object.entries(upload.errors)) {
    const group = `${snippet(entry.body)} (${code})`
    const interim =
      entry.wording === 'interim'
        ? ' Interim wording: UCD has not reviewed it.'
        : ''
    const one = placeholdersOf(entry.body).includes('ref')
    if (entry.title) {
      fields[`${code}${SEPARATOR}title`] = wordsField(
        'Page heading',
        entry.title,
        group,
        { links: false, hint: `Replaces the page's heading.${interim}` }
      )
    }
    fields[`${code}${SEPARATOR}body`] = wordsField(
      one ? 'Words, for one habitat' : 'Words',
      entry.body,
      group,
      { hint: `${LINK_HINT}${interim}` }
    )
    if (entry.bodySeveral) {
      fields[`${code}${SEPARATOR}bodySeveral`] = wordsField(
        'Words, for several habitats (listed below them)',
        entry.bodySeveral,
        group,
        { hint: `${LINK_HINT}${interim}` }
      )
    }
  }
  return {
    title: 'File refused',
    route: '/error-file, when an uploaded file is refused',
    chosenBy: 'the problems the backend found in the file',
    fields
  }
}

/** Where a field's words are in error-text.yaml: one place, or several. */
function pathsOf(key) {
  const [owner, name] = key.split(SEPARATOR)
  if (owner === 'page') {
    return [['upload', 'page', name]]
  }
  if (owner === 'fileProblem') {
    return [['upload', 'fileProblem', name]]
  }
  if (owner === 'heading') {
    return headings
      .get(key)
      .map((code) => ['upload', 'errors', code, 'subheading'])
  }
  return [['upload', 'errors', owner, name]]
}

/** Write the edited words into error-text.yaml (error-text-file.mjs). */
export function saveUploadErrors(page, root) {
  return writeErrorText(
    Object.entries(page.fields).flatMap(([key, entry]) =>
      pathsOf(key).map((at) => ({ path: at, text: entry.text }))
    ),
    root
  )
}

// Marks put round each field's words before the service's code lays the page
// out, and turned into the editor's markings once the page is drawn. They are
// characters no words use, so they pass through the code untouched.
const OPEN = ''
const MIDDLE = ''
const CLOSE = ''
const MARKED = new RegExp(`${OPEN}(\\w+)${MIDDLE}`, 'g')

const mark = (key, text) => `${OPEN}${key}${MIDDLE}${text}${CLOSE}`

/** The editor's markings, in place of the marks, in a drawn page. */
export function showMarks(html) {
  return html
    .replaceAll(/<title>[^<]*<\/title>/g, (title) =>
      title.replaceAll(MARKED, '').replaceAll(CLOSE, '')
    )
    .replaceAll(
      MARKED,
      `<span class="ce-field" data-ce-page="${UPLOAD_ERRORS_ID}" data-ce="$1">`
    )
    .replaceAll(CLOSE, '</span>')
}

/**
 * Put the drafts, marked, where the service's code reads its words. The
 * editor runs on its own, so changing them changes no one's page.
 */
function useDrafts(page) {
  const words = (key) => mark(key, page.fields[key].text)
  for (const key of Object.keys(PAGE_FIELDS)) {
    dropoutCopy.page[key] = words(`page${SEPARATOR}${key}`)
  }
  dropoutCopy.fileProblem.body = words(`fileProblem${SEPARATOR}body`)
  for (const [code, entry] of Object.entries(dropoutCopy.errors)) {
    entry.subheading = words(headingOf(code))
    entry.body = words(`${code}${SEPARATOR}body`)
    if (entry.bodySeveral) {
      entry.bodySeveral = words(`${code}${SEPARATOR}bodySeveral`)
    }
    if (entry.title) {
      entry.title = words(`${code}${SEPARATOR}title`)
    }
  }
}

const PAIR = 'PARCEL_OVERLAPS'
const TREE = /TREE/
const REFS = ['H3', 'H7', 'H12']
const UNLISTED = 2

/** An error as the backend sends it, about one habitat or several. */
export function sampleError(code, several) {
  const copy = dropoutCopy.errors[code]
  const aboutHabitats =
    !copy || copy.bodySeveral || placeholdersOf(copy.body).includes('ref')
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
          feature_ref_b: `H${20 + index}`,
          fid_b: index * 2 + 2
        }
      : { feature_ref: ref.replace('H', prefix), fid: index + 3 }
  )
  return {
    code,
    details: {
      sample,
      count: several ? sample.length + UNLISTED : sample.length
    }
  }
}

/**
 * The template's data for the drop-out page with these errors, in the drafts'
 * words, marked.
 */
export function fileRefusedData(page, errors) {
  useDrafts(page)
  const dropout = errors.length ? dropoutPage(errors, '#upload') : null
  return {
    page: dropoutCopy.page,
    dropout,
    backHref: '#upload',
    pageTitle: (dropout?.h1 ?? dropoutCopy.page.noErrorsHeading)
      .replaceAll(MARKED, '')
      .replaceAll(CLOSE, '')
  }
}
