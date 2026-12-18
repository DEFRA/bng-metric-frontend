import {
  WORDING_STATUS,
  wordingStatus
} from '../../src/server/common/error-text/wording.js'
import {
  ENTRY_PLACEHOLDERS,
  LINK_TARGET_NAMES,
  PLACEHOLDERS
} from './placeholders.mjs'
import { readErrorTextSource } from './read.mjs'

// error-text.yaml as rows, one for each error ID, for product, BAs and UCD to
// review its messages in one table. No I/O: each writer takes these rows and
// COLUMNS as they are, so the three formats hold the same content.
//
// An ID is the backend's code for a drop-out page or edit error, so a code
// met in both is one row, and the entry's dotted place in the file for
// anything else. Every group is given by default: see ROW_GROUPS. An
// error with no words of its own shows a shared fallback's, so its row
// repeats them and names the fallback, which can have a row of its own.

/** How far an error's wording has got, as the Status column says it. */
export const STATUS = Object.freeze({
  NEEDS_CONTENT: 'Needs content',
  AWAITING_UCD: 'Awaiting UCD',
  FINAL: 'Final'
})

const STATUS_OF = Object.freeze({
  [WORDING_STATUS.NONE]: STATUS.NEEDS_CONTENT,
  [WORDING_STATUS.INTERIM]: STATUS.AWAITING_UCD,
  [WORDING_STATUS.FINAL]: STATUS.FINAL
})

// Least finished first: a row made of two entries is as far on as the less
// finished of them.
export const STATUS_ORDER = Object.freeze([
  STATUS.NEEDS_CONTENT,
  STATUS.AWAITING_UCD,
  STATUS.FINAL
])

/** Every column, in order, with its width in characters for the .xlsx. */
export const COLUMNS = Object.freeze([
  { key: 'id', header: 'Error ID', width: 36 },
  { key: 'shown', header: 'Where it is shown', width: 20 },
  { key: 'status', header: 'Status', width: 14 },
  { key: 'summary', header: 'Error summary', width: 40 },
  { key: 'inline', header: 'Inline message', width: 40 },
  { key: 'pageHeading', header: 'Page heading', width: 40 },
  { key: 'subheading', header: 'Subheading', width: 18 },
  { key: 'body', header: 'Body', width: 60 },
  { key: 'pageHeadingSeveral', header: 'Page heading (several)', width: 40 },
  { key: 'subheadingSeveral', header: 'Subheading (several)', width: 18 },
  { key: 'bodySeveral', header: 'Body (several)', width: 60 },
  { key: 'listHeading', header: 'List heading', width: 60 },
  { key: 'item', header: 'Item', width: 40 },
  { key: 'detail', header: 'Detail', width: 40 },
  { key: 'listNote', header: 'List note', width: 30 },
  { key: 'sharedPage', header: 'Shared page', width: 40 },
  { key: 'sharedHeading', header: 'Shared list heading', width: 40 },
  { key: 'shownInstead', header: 'Shown instead', width: 50 },
  { key: 'values', header: 'Values it fills in', width: 60 },
  { key: 'links', header: 'Links', width: 40 },
  { key: 'source', header: 'Source', width: 50 }
])

// The columns that hold words a customer sees.
export const WORDING_KEYS = Object.freeze([
  'summary',
  'inline',
  'pageHeading',
  'subheading',
  'body',
  'pageHeadingSeveral',
  'subheadingSeveral',
  'bodySeveral',
  'listHeading',
  'item',
  'detail',
  'listNote'
])

/**
 * The columns that say where an error's words come from, when not its own:
 * a shared page, a shared title heading its problems list entry, or what is
 * shown in place of words it has yet to have.
 */
export const SHARED_KEYS = Object.freeze([
  'sharedPage',
  'sharedHeading',
  'shownInstead'
])

/** Where a customer meets an entry, as the Where it is shown column says. */
export const SHOWN = Object.freeze({
  COMMON: 'Every page',
  FILE_CHECK: 'Upload page, when the file check could not start or finish',
  UPLOAD: 'Drop-out page',
  FALLBACK: 'Drop-out page, in place of an error’s own words',
  EDIT: 'Edit made on screen',
  FORM: 'Form',
  PAGE: 'Whole page',
  HABITAT: 'Habitat details page, in its Errors panel',
  ACTION: 'Project summary, in its Actions table'
})

/**
 * The kinds of row the file gives, by the part of it they come from. The
 * export gives every one; buildRows' `groups` can ask for fewer, without
 * changing how their rows are built.
 */
export const ROW_GROUPS = Object.freeze({
  /** The backend's error codes, such as VALIDATION_UNAVAILABLE: upload.errors and edit. */
  CODES: 'codes',
  /** The drop-out page's shared fallbacks, such as upload.catchAll. */
  FALLBACKS: 'fallbacks',
  /** fileCheck.*: the upload page's words for a check that could not finish. */
  FILE_CHECK: 'file-check',
  /** The drop-out page's other words, such as upload.page.title. */
  UPLOAD_TEXT: 'upload-text',
  /** common.*: what every page falls back to. */
  COMMON: 'common',
  /** forms.*: each form check's message. */
  FORMS: 'forms',
  /** pages.*: whole error pages. */
  PAGES: 'pages',
  /** habitat.*: the Errors panel on a habitat's details page. */
  HABITAT: 'habitat',
  /** actions.*: the Project Summary's Actions rows for a habitat's error. */
  ACTIONS: 'actions'
})

/** Every group, in the order a full export lists them. */
export const ALL_GROUPS = Object.freeze(Object.values(ROW_GROUPS))

/**
 * What the export gives: every group, so that it holds every message a
 * customer can see (BMD-1204 AC1).
 */
export const DEFAULT_GROUPS = ALL_GROUPS

/** Said of a {name} or link target that placeholders.mjs does not explain. */
export const NOT_EXPLAINED = 'not explained yet'

// What an upload error's singleProblemPage named a shared page by, and what
// its problemsList named the catch-all title by, before BMD-1110 worded every
// error of its own. A file from before then, such as a base commit compared
// with, still has them.
const SHARED_PAGE = Object.freeze({
  CATCH_ALL: 'catch-all',
  FILE_PROBLEM: 'file-problem',
  SERVICE_PROBLEM: 'service-problem'
})
const PROBLEMS_LIST_CATCH_ALL = 'catch-all'

/**
 * The upload section's shared fallbacks, by the name singleProblemPage gave
 * them. Since BMD-1110 the file has the file problem alone.
 */
export const FALLBACKS = Object.freeze({
  [SHARED_PAGE.CATCH_ALL]: {
    key: 'catchAll',
    label: 'Catch-all',
    // An older file's catch-all had a copy for each template.
    templates: [
      ['legacyTemplate', 'For a legacy template file'],
      ['serviceTemplate', 'For a BNG Service template file']
    ]
  },
  [SHARED_PAGE.FILE_PROBLEM]: { key: 'fileProblem', label: 'File problem' },
  [SHARED_PAGE.SERVICE_PROBLEM]: {
    key: 'serviceProblem',
    label: 'Service problem'
  }
})

// The pages entry an edit page shows for a refusal it has no words for: it
// passes the backend's 422 on, and a 400 or 422 shows this page
// (src/server/common/helpers/errors.js).
const REFUSED_EDIT_PAGE = 'badRequest'

const PLACEHOLDER = /\{(\w+)\}/g
const LINK = /\[([^\]]+)\]\(([^)]+)\)/g
// A link as the user sees it: its text alone. The Links column says where
// each goes.
const LINK_TEXT = /\[([^\]]+)\]\([^)]+\)/g

function asShown(text) {
  return text.replaceAll(LINK_TEXT, '$1')
}

/** The {names} texts use, each once, in order. */
function placeholdersIn(texts) {
  return unique(
    texts
      .flat()
      .filter(Boolean)
      .flatMap((text) => [...String(text).matchAll(PLACEHOLDER)])
      .map(([, name]) => name)
  )
}

/** Names as a reader lists them: "{a}", "{a} and {b}", "{a}, {b} and {c}". */
function listed(names, last) {
  const braced = names.map((name) => `{${name}}`)
  return braced.length < 2
    ? braced.join('')
    : `${braced.slice(0, -1).join(', ')} ${last} ${braced.at(-1)}`
}

/**
 * A list of options as one text, each after the first saying when it is
 * used: the page shows the first whose {values} it can fill, so a later one
 * stands in when a value the one before it names is not known.
 * "This parcel {ref} …", then "If {ref} is not known: Your … file …".
 */
function optionsText(options) {
  const list = [options].flat()
  return list
    .map((text, index) => {
      if (index === 0) {
        return text
      }
      const own = placeholdersIn([text])
      const missing = placeholdersIn([list[index - 1]]).filter(
        (name) => !own.includes(name)
      )
      return missing.length > 0
        ? `If ${listed(missing, 'or')} is not known: ${text}`
        : `Otherwise: ${text}`
    })
    .join('\n')
}

// A whole page given in versions: the page shows the first whose title,
// subheading and body it can fill.
const NO_TEXT = '(none)'

/**
 * When each version of a page is shown, as a line of a cell begins: the
 * values it needs are known, and the last otherwise.
 */
function versionConditions(pages) {
  return pages.map((page, index) => {
    // A part given as options can always be filled by its last, so only that
    // one's values decide whether the version is shown.
    const names = placeholdersIn(
      [page.title, page.subheading, page.body]
        .filter((part) => part !== undefined)
        .map((part) => [part].flat().at(-1))
    )
    return index === pages.length - 1 || names.length === 0
      ? 'Otherwise'
      : `If ${listed(names, 'and')} ${names.length === 1 ? 'is' : 'are'} known`
  })
}

/**
 * One part of a page given in versions: shown once when every version says
 * the same, and otherwise a line a version, after when it is shown, so each
 * column of the row reads alike. A version's own options follow it indented,
 * so none is read as another version.
 */
function versionsText(texts, conditions) {
  if (texts.every((text) => text === undefined)) {
    return undefined
  }
  if (new Set(texts).size === 1) {
    return texts[0]
  }
  return texts
    .map(
      (text, index) =>
        `${conditions[index]}: ${(text ?? NO_TEXT).replaceAll('\n', '\n  ')}`
    )
    .join('\n')
}

/** A bullet given as parts, each shown when its values are known. */
function partsText(parts) {
  return [parts].flat().join('')
}

/** Words given alone, or as `text` beside a `wording` field. */
function wordsOf(entry) {
  return typeof entry === 'string' ? entry : entry.text
}

function statusOf(entry) {
  return STATUS_OF[wordingStatus(entry)]
}

/** One text for what each copy says, labelled by copy when they differ. */
function sameOrLabelled(labelled) {
  const texts = labelled.filter(([, text]) => text !== undefined)
  if (texts.length === 0) {
    return undefined
  }
  const distinct = new Set(texts.map(([, text]) => text))
  return distinct.size === 1
    ? texts[0][1]
    : texts.map(([label, text]) => `${label}: ${text}`).join('\n')
}

/**
 * A key of an upload error's problemsList, with each variant that rewords it:
 * "bng-service variant: …".
 */
function withVariants(problemsList, key, render) {
  const own = problemsList[key] === undefined ? [] : [render(problemsList[key])]
  const variants = Object.entries(problemsList.variants ?? {})
    .filter(([, variant]) => variant[key] !== undefined)
    .map(([name, variant]) => `${name} variant: ${render(variant[key])}`)
  return variants.length > 0 || own.length > 0
    ? [...own, ...variants].join('\n')
    : undefined
}

/**
 * A single-problem page's words, one cell a part. A page given in versions
 * gives each its line in every cell, after when it is shown.
 *
 * @param {object | object[]} copies - a page, or its versions
 */
function pageCopyCells(copies) {
  const list = [copies].flat()
  const conditions = versionConditions(list)
  const cell = (key) =>
    versionsText(
      list.map((copy) =>
        copy[key] === undefined ? undefined : optionsText(copy[key])
      ),
      conditions
    )
  return {
    pageHeading: cell('title'),
    subheading: cell('subheading'),
    body: cell('body')
  }
}

function newRow(id, shown, entry, path) {
  return {
    id,
    shown: [shown],
    statuses: [statusOf(entry)],
    cells: {},
    paths: [path],
    shared: { sharedPage: [], sharedHeading: [], shownInstead: [] }
  }
}

function commonRows({ common }) {
  return Object.entries(common).map(([key, entry]) => {
    const row = newRow(`common.${key}`, SHOWN.COMMON, entry, ['common', key])
    row.cells.body = wordsOf(entry)
    return row
  })
}

/**
 * The upload section's groups of words that are not an error's own: the
 * pieces the drop-out page builds an error's message from.
 */
export const UPLOAD_TEXT_GROUPS = Object.freeze([
  'page',
  'names',
  'unknown',
  'distinctiveness',
  'layers',
  'stages'
])

/**
 * Whether a row is one of the drop-out page's building blocks, such as
 * upload.page.opensInNewTab or upload.unknown.blank, rather than an error.
 *
 * @param {{ id: string }} row
 * @returns {boolean}
 */
export function isUploadText({ id }) {
  return UPLOAD_TEXT_GROUPS.some((group) => id.startsWith(`upload.${group}.`))
}

/** The upload section's strings that are not an error's: page, names and so on. */
function uploadTextRows({ upload }) {
  return UPLOAD_TEXT_GROUPS.flatMap((group) =>
    Object.entries(upload[group] ?? {}).map(([key, text]) => {
      const row = newRow(`upload.${group}.${key}`, SHOWN.UPLOAD, text, [
        'upload',
        group,
        key
      ])
      row.cells.body = optionsText(text)
      return row
    })
  )
}

/** The copies a fallback has: one per template for the catch-all. */
function fallbackCopies(upload, fallback) {
  const copy = upload[fallback.key]
  return fallback.templates
    ? fallback.templates.map(([key, label]) => ({
        label,
        copy: copy[key],
        path: ['upload', fallback.key, key]
      }))
    : [{ label: fallback.label, copy, path: ['upload', fallback.key] }]
}

// A fallback with no title of its own (the file problem since BMD-1110) shows
// the page's title as its H1.
function fallbackCells(upload, fallback) {
  const copies = fallbackCopies(upload, fallback)
  const cell = (key) =>
    sameOrLabelled(copies.map(({ label, copy }) => [label, copy[key]]))
  return {
    pageHeading: cell('title') ?? upload.page?.title,
    subheading: cell('subheading'),
    body: cell('body')
  }
}

/** The status of each copy of a fallback, as words a row repeats. */
function fallbackStatuses(upload, fallback) {
  return fallbackCopies(upload, fallback).map(({ copy }) => statusOf(copy))
}

/** The words of a single-problem page worded for several, in their own columns. */
function severalCells(copies) {
  const { pageHeading, subheading, body } = pageCopyCells(copies)
  return {
    pageHeadingSeveral: pageHeading,
    subheadingSeveral: subheading,
    bodySeveral: body
  }
}

/**
 * An upload error's single-problem page's words: worded for any number, or
 * for one and for several, the last in its own columns.
 */
function singleProblemCells(page) {
  if (page === undefined) {
    return {}
  }
  if (!Object.hasOwn(page, 'one')) {
    return pageCopyCells(page)
  }
  return page.several === undefined
    ? pageCopyCells(page.one)
    : { ...pageCopyCells(page.one), ...severalCells(page.several) }
}

// What a user sees in place of a single-problem page an error has no
// wording for: its entry in the problems list.
const LIST_INSTEAD =
  "the problems list, under this error's heading (in List heading)"

/**
 * When an error is shown in the problems list for want of a single-problem
 * page: it has none, or one worded for one habitat when it names several.
 */
function listShownInstead(page) {
  if (page === undefined) {
    return [`If this is the file's only problem: ${LIST_INSTEAD}`]
  }
  return Object.hasOwn(page, 'one') && page.several === undefined
    ? [`With several habitats: ${LIST_INSTEAD}`]
    : []
}

/**
 * An upload error's words as the drop-out page shows them since BMD-1110: its
 * H1 (the page's own title unless it has one), its subheading, and its body
 * for one habitat and for several.
 */
function wordedErrorCells(upload, entry) {
  return {
    pageHeading: entry.title ?? upload.page.title,
    subheading: entry.subheading,
    body: entry.body,
    bodySeveral: entry.bodySeveral
  }
}

/**
 * An upload error's row, noting in `usage` each fallback it shows. A row
 * repeating a fallback's words is no further on than that fallback.
 */
function uploadErrorRow(upload, code, entry, usage) {
  const { singleProblemPage, problemsList } = entry
  const row = newRow(code, SHOWN.UPLOAD, entry, ['upload', 'errors', code])
  if (problemsList === undefined) {
    Object.assign(row.cells, wordedErrorCells(upload, entry))
    return row
  }

  if (typeof singleProblemPage === 'string') {
    const fallback = FALLBACKS[singleProblemPage]
    Object.assign(row.cells, fallbackCells(upload, fallback))
    row.statuses.push(...fallbackStatuses(upload, fallback))
    row.shared.sharedPage.push(
      `${fallback.label} (upload.${fallback.key}): words in Page heading and Body`
    )
    usage[singleProblemPage].alone.push(code)
  } else {
    Object.assign(row.cells, singleProblemCells(singleProblemPage))
    row.shared.shownInstead.push(...listShownInstead(singleProblemPage))
  }

  if (problemsList === PROBLEMS_LIST_CATCH_ALL) {
    const fallback = FALLBACKS[SHARED_PAGE.CATCH_ALL]
    row.cells.listHeading = fallbackCells(upload, fallback).pageHeading
    row.statuses.push(...fallbackStatuses(upload, fallback))
    row.shared.sharedHeading.push(
      `${fallback.label} title (upload.${fallback.key}): words in List heading`
    )
    usage[SHARED_PAGE.CATCH_ALL].listed.push(code)
  } else {
    Object.assign(row.cells, {
      listHeading: withVariants(problemsList, 'heading', String),
      item: withVariants(problemsList, 'item', partsText),
      detail: withVariants(problemsList, 'detail', partsText),
      listNote: problemsList.note
    })
    row.partsNote = [
      problemsList,
      ...Object.values(problemsList.variants ?? {})
    ].some(({ item, detail }) => Array.isArray(item) || Array.isArray(detail))
  }
  return row
}

function usedBy(codes, when) {
  return codes.length > 0
    ? [`${when} by ${codes.length}: ${codes.join(', ')}`]
    : []
}

/** The fallbacks a file has: every one before BMD-1110, the file problem since. */
function fallbacksIn(upload) {
  return Object.entries(FALLBACKS).filter(([, { key }]) =>
    Object.hasOwn(upload, key)
  )
}

function fallbackRows(upload, usage) {
  return fallbacksIn(upload).map(([name, fallback]) => {
    const row = {
      id: `upload.${fallback.key}`,
      shown: [SHOWN.FALLBACK],
      statuses: fallbackStatuses(upload, fallback),
      cells: fallbackCells(upload, fallback),
      paths: [['upload', fallback.key]],
      // A shared page's own row says which errors use it.
      shared: {
        sharedPage: usedBy(usage[name].alone, 'Shown alone'),
        sharedHeading: usedBy(usage[name].listed, 'Its title heads a list'),
        shownInstead: []
      }
    }
    return row
  })
}

/**
 * What an edit with no words of its own shows: the error page a refused save
 * takes the user to, quoted, so whoever reviews the wording sees what the
 * user sees today.
 */
function unwordedEditText(pages) {
  const page = pages?.[REFUSED_EDIT_PAGE]
  const lines = [
    ...(page?.title ? [`Heading: ${page.title}`] : []),
    ...(page?.body ?? []).map((line) => `Body: ${line}`)
  ]
  const intro = `If a change made on screen is refused: the error page pages.${REFUSED_EDIT_PAGE}, in place of the form`
  return [intro, ...lines].join('\n')
}

function editRow(code, entry, pages) {
  const row = newRow(code, SHOWN.EDIT, entry, ['edit', code])
  // A refusal no one field can put right is shown in the error summary only.
  row.cells.summary = entry.summary ?? entry.summaryOnly
  row.cells.inline = entry.inline
  if (row.cells.summary === undefined) {
    row.shared.shownInstead.push(unwordedEditText(pages))
    // No further on than the page shown in its place.
    if (pages?.[REFUSED_EDIT_PAGE]) {
      row.statuses.push(statusOf(pages[REFUSED_EDIT_PAGE]))
    }
  }
  return row
}

/** A code met on the drop-out page and on an edit: one row for both. */
function merge(upload, edit) {
  return {
    ...upload,
    shown: [...upload.shown, ...edit.shown],
    statuses: [...upload.statuses, ...edit.statuses],
    cells: {
      ...upload.cells,
      summary: edit.cells.summary,
      inline: edit.cells.inline
    },
    paths: [...upload.paths, ...edit.paths],
    shared: Object.fromEntries(
      SHARED_KEYS.map((key) => [
        key,
        [...upload.shared[key], ...edit.shared[key]]
      ])
    )
  }
}

function uploadAndEditRows(value) {
  const { upload, edit } = value
  const usage = Object.fromEntries(
    Object.keys(FALLBACKS).map((name) => [name, { alone: [], listed: [] }])
  )
  const edits = new Map(
    Object.entries(edit).map(([code, entry]) => [
      code,
      editRow(code, entry, value.pages)
    ])
  )
  const errors = Object.entries(upload.errors).map(([code, entry]) => {
    const row = uploadErrorRow(upload, code, entry, usage)
    const met = edits.get(code)
    edits.delete(code)
    return met ? merge(row, met) : row
  })
  return {
    codes: [...errors, ...edits.values()],
    fallbacks: fallbackRows(upload, usage)
  }
}

function fileCheckRows({ fileCheck }) {
  // A file from before the section, such as a base commit compared with, has
  // none.
  return Object.entries(fileCheck ?? {}).map(([rule, entry]) => {
    const row = newRow(`fileCheck.${rule}`, SHOWN.FILE_CHECK, entry, [
      'fileCheck',
      rule
    ])
    // The same words in the error summary and against the file input.
    row.cells.summary = wordsOf(entry)
    row.cells.inline = wordsOf(entry)
    return row
  })
}

function formRows({ forms, common }) {
  return Object.entries(forms).flatMap(([field, rules]) =>
    Object.entries(rules).map(([rule, entry]) => {
      const row = newRow(`forms.${field}.${rule}`, SHOWN.FORM, entry, [
        'forms',
        field,
        rule
      ])
      if (typeof entry === 'string' || entry.text) {
        row.cells.summary = wordsOf(entry)
        row.cells.inline = wordsOf(entry)
      } else if (entry.summary) {
        row.cells.summary = entry.summary
        row.cells.inline = entry.inline
      } else {
        row.cells.summary = wordsOf(common.unworded)
        row.cells.inline = wordsOf(common.unworded)
        row.shared.shownInstead.push(
          'common.unworded: words in Error summary and Inline message'
        )
      }
      return row
    })
  )
}

function pageRows({ pages }) {
  return Object.entries(pages).map(([key, page]) => {
    const row = newRow(`pages.${key}`, SHOWN.PAGE, page, ['pages', key])
    row.cells.pageHeading = page.title
    row.cells.body = pageBody(page)
    return row
  })
}

/**
 * A page's body as it reads: its tab title, where it is not the heading, its
 * lines, then its button, if it has one, and the lines after the button.
 *
 * @param {{ tabTitle?: string, body?: string[], button?: string, afterButton?: string[] }} page
 * @returns {string | undefined}
 */
function pageBody(page) {
  const lines = [
    ...(page.tabTitle ? [`Tab title: ${page.tabTitle}`] : []),
    ...(page.body ?? []),
    ...(page.button ? [`Button: ${page.button}`] : []),
    ...(page.afterButton ?? [])
  ]
  return lines.length > 0 ? lines.join('\n') : undefined
}

function habitatRows({ habitat }) {
  // A file from before the section, such as a base commit compared with, has
  // none.
  return Object.entries(habitat ?? {}).map(([key, entry]) => {
    const row = newRow(`habitat.${key}`, SHOWN.HABITAT, entry, ['habitat', key])
    // The heading of the Errors panel that lists the error, over its text.
    row.cells.subheading = entry.heading
    row.cells.body = entry.text
    return row
  })
}

function actionRows({ actions }) {
  // A file from before the section, such as a base commit compared with, has
  // none.
  return Object.entries(actions ?? {}).map(([key, entry]) => {
    const row = newRow(`actions.${key}`, SHOWN.ACTION, entry, ['actions', key])
    row.cells.body = `${entry.description}\nLink: ${entry.linkText}`
    return row
  })
}

function unique(values) {
  return [...new Set(values)]
}

function valuesText(row, words) {
  const names = unique(
    words.flatMap((text) =>
      [...text.matchAll(PLACEHOLDER)].map(([, name]) => name)
    )
  )
  const lines = names.map((name) => {
    const meaning =
      ENTRY_PLACEHOLDERS[row.id]?.[name] ?? PLACEHOLDERS[name] ?? NOT_EXPLAINED
    return `{${name}}: ${meaning}`
  })
  if (row.partsNote) {
    lines.push(
      'A part of a bullet is left out when any of its values is not known.'
    )
  }
  return lines.join('\n')
}

/**
 * Each link, by the words it is shown as, and where it goes: "upload a new
 * file": the upload page. The cells show a link by its words alone.
 */
function linksText(words, value) {
  // Each link once, by its words and where it goes.
  const links = new Map()
  for (const text of words) {
    for (const [, linkText, target] of text.matchAll(LINK)) {
      links.set(JSON.stringify([linkText, target]), { linkText, target })
    }
  }
  return [...links.values()]
    .map(({ linkText, target }) => {
      const name = LINK_TARGET_NAMES[target] ?? NOT_EXPLAINED
      const url = value.upload.links[target]
      return `"${linkText}": ${url ? `${name}, ${url}` : name}`
    })
    .join('\n')
}

function finish(row, file, sourceUrl) {
  const words = WORDING_KEYS.map((key) => row.cells[key]).filter(Boolean)
  const status = STATUS_ORDER.find((s) => row.statuses.includes(s))
  const cells = Object.fromEntries(
    WORDING_KEYS.map((key) => [key, asShown(row.cells[key] ?? '')])
  )
  const shared = Object.fromEntries(
    SHARED_KEYS.map((key) => [key, row.shared[key].join('\n')])
  )
  return {
    id: row.id,
    shown: unique(row.shown).join('; '),
    status,
    ...cells,
    ...Object.fromEntries(
      SHARED_KEYS.map((key) => [key, asShown(shared[key])])
    ),
    values: valuesText(row, words),
    // From the words as written, before their links are shown as text, and
    // those of a page shown instead, as they can hold links.
    links: linksText([...words, shared.shownInstead], file.value),
    source: row.paths.map((path) => sourceUrl(file.lineOf(path))).join('\n')
  }
}

/** Sort by error ID, ignoring case. */
function byId(a, b) {
  return a.id.localeCompare(b.id, 'en', { sensitivity: 'base' })
}

/**
 * Refuse a group buildRows does not know, naming those it does.
 *
 * @param {string[]} groups
 */
export function checkGroups(groups) {
  const unknown = groups.filter((group) => !ALL_GROUPS.includes(group))
  if (unknown.length > 0) {
    throw new Error(
      `Unknown row group ${unknown.join(', ')}: choose from ${ALL_GROUPS.join(', ')}`
    )
  }
}

/** Each group's rows, before they are finished. */
function rowsByGroup(value) {
  const { codes, fallbacks } = uploadAndEditRows(value)
  return {
    [ROW_GROUPS.CODES]: codes,
    [ROW_GROUPS.FALLBACKS]: fallbacks,
    [ROW_GROUPS.FILE_CHECK]: fileCheckRows(value),
    [ROW_GROUPS.UPLOAD_TEXT]: uploadTextRows(value),
    [ROW_GROUPS.COMMON]: commonRows(value),
    [ROW_GROUPS.FORMS]: formRows(value),
    [ROW_GROUPS.PAGES]: pageRows(value),
    [ROW_GROUPS.HABITAT]: habitatRows(value),
    [ROW_GROUPS.ACTIONS]: actionRows(value)
  }
}

/**
 * error-text.yaml's rows, sorted by error ID.
 *
 * @param {string} source - error-text.yaml's text
 * @param {{ sourceUrl?: (line: number) => string, groups?: readonly string[] }} [options]
 *   sourceUrl: the link to a line of the file, by default its line anchor
 *   alone; groups: which of ROW_GROUPS to give, by default DEFAULT_GROUPS
 * @returns {Array<Record<string, string>>} a row has a value for each of COLUMNS' keys
 */
export function buildRows(
  source,
  { sourceUrl = (line) => `#L${line}`, groups = DEFAULT_GROUPS } = {}
) {
  checkGroups(groups)
  const file = readErrorTextSource(source)
  const byGroup = rowsByGroup(file.value)
  return unique(groups)
    .flatMap((group) => byGroup[group])
    .map((row) => finish(row, file, sourceUrl))
    .sort(byId)
}

/**
 * How many rows have each status.
 *
 * @param {Array<{ status: string }>} rows
 * @returns {Record<string, number>}
 */
export function statusCounts(rows) {
  return Object.fromEntries(
    STATUS_ORDER.map((status) => [
      status,
      rows.filter((row) => row.status === status).length
    ])
  )
}
