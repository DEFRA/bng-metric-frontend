import ExcelJS from 'exceljs'

import { COLUMNS, SHOWN, STATUS, WORDING_KEYS, isUploadText } from './rows.mjs'

// UCD's content design sheet, a Google Sheet that is the master copy of the
// error wording they have checked, compared with the export's rows: for each
// of the sheet's rows, whether the service shows the same words, and which
// error codes one has and not the other. No I/O but fetchSheet.
//
// The sheet has three tabs, each with a row for each problem, a "Code" column
// naming the error ID or IDs it is for, and its words in the columns the
// customer reads them in:
// - "Service error codes": the backend's error codes and the drop-out page's
//   shared pages, in the parts of the drop-out page: H1, H2, body, and body
//   for several habitats. Its layout is the problems list's: the H1 is the
//   problems list's own heading, the H2 the layer's subheading and the body
//   the problem's line. The service still shows most errors on a
//   single-problem page of their own, so each part is compared with the
//   service's words for either.
// - "Form errors": each form's errors, and edits made on screen, by the error
//   summary and the message beside the field.
// - "Page errors": whole pages shown in place of the page asked for, the
//   upload page's file check, and the words every page shares.
// A row is found by its number in its tab, as the sheet has no ID column.

/** The columns each tab has besides its wording, by their header. */
const PROBLEM_HEADER = 'Problem'
const CODE_HEADER = 'Code'

/**
 * Each tab's columns besides its wording: carried into the workbook laid out
 * like the sheet, and blank when the tab has no such column.
 */
export const SHEET_OTHER_HEADERS = Object.freeze({
  whenChecked: 'When checked',
  candidate: 'Candidate for user testing?',
  jira: 'Original Jira'
})

/**
 * Each tab of the sheet: its name, its category column's header, and each
 * part of its wording, with its column's header and the export's columns
 * that can hold the service's words for it, its own page's first. `layout`
 * names the columns the workbook laid out like the sheet fills that part
 * from, when they are not `service`'s. The service sheet's H1 also matches
 * the problems list's own heading, its H1.
 */
export const SHEET_TABS = Object.freeze([
  Object.freeze({
    key: 'codes',
    name: 'Service error codes',
    category: 'Error category',
    parts: Object.freeze([
      {
        key: 'h1',
        label: 'H1',
        header: 'Dropout page title (H1)',
        service: ['pageHeading', 'pageHeadingSeveral'],
        listPageTitle: true
      },
      {
        key: 'h2',
        label: 'H2',
        header: 'Dropout error subheading (H2)',
        service: ['subheading', 'subheadingSeveral']
      },
      {
        key: 'body',
        label: 'Body',
        header: 'Bodytext',
        service: ['body', 'listHeading']
      },
      {
        key: 'plural',
        label: 'Plural',
        header: 'Bodytext (Plural)',
        service: ['bodySeveral', 'listHeading'],
        layout: ['bodySeveral']
      }
    ])
  }),
  Object.freeze({
    key: 'forms',
    name: 'Form errors',
    category: 'Error category (page)',
    parts: Object.freeze([
      {
        key: 'summary',
        label: 'Summary',
        header: 'Error summary',
        service: ['summary']
      },
      {
        key: 'inline',
        label: 'Inline',
        header: 'Inline message',
        service: ['inline']
      }
    ])
  }),
  Object.freeze({
    key: 'pages',
    name: 'Page errors',
    category: 'Error category',
    parts: Object.freeze([
      {
        key: 'h1',
        label: 'H1',
        header: 'Page title (H1)',
        service: ['pageHeading']
      },
      { key: 'body', label: 'Body', header: 'Bodytext', service: ['body'] },
      {
        key: 'summary',
        label: 'Summary',
        header: 'Error summary',
        service: ['summary']
      },
      {
        key: 'inline',
        label: 'Inline',
        header: 'Inline message',
        service: ['inline']
      }
    ])
  })
])

const TABS_BY_KEY = new Map(SHEET_TABS.map((tab) => [tab.key, tab]))

/** What the comparison says of a row, as the Check column says it. */
export const CHECK = Object.freeze({
  MATCHES: 'Matches',
  DIFFERS: 'Differs',
  DIFFERS_FROM_FINAL: 'Differs from Final',
  NOT_IN_SERVICE: 'Not in service',
  NOT_IN_SHEET: 'Not in sheet',
  NO_WORDING: 'No wording in sheet',
  DUPLICATE: 'Duplicate row',
  NO_CODE: 'No error code in sheet',
  NOT_COMPARED: 'Sheet not read'
})

/** Most in need of a fix first, as the counts list them. */
export const CHECK_ORDER = Object.freeze([
  CHECK.DIFFERS_FROM_FINAL,
  CHECK.NOT_IN_SERVICE,
  CHECK.NOT_IN_SHEET,
  CHECK.DIFFERS,
  CHECK.NO_CODE,
  CHECK.DUPLICATE,
  CHECK.NO_WORDING,
  CHECK.MATCHES,
  CHECK.NOT_COMPARED
])

/**
 * A status lozenge's colour for each check, as Confluence names them: red for
 * what must be fixed or decided, yellow for wording still to change, grey for
 * the sheet's own. The workbook laid out like the sheet fills each row in the
 * same colour.
 */
export const CHECK_COLOURS = Object.freeze({
  [CHECK.MATCHES]: 'Green',
  [CHECK.DIFFERS]: 'Yellow',
  [CHECK.DIFFERS_FROM_FINAL]: 'Red',
  [CHECK.NOT_IN_SERVICE]: 'Red',
  [CHECK.NOT_IN_SHEET]: 'Red',
  [CHECK.NO_WORDING]: 'Grey',
  [CHECK.DUPLICATE]: 'Grey',
  [CHECK.NO_CODE]: 'Grey',
  [CHECK.NOT_COMPARED]: 'Grey'
})

// The rows whose words are the problems list's H1. upload.page.title is the
// browser's title alone, so is not compared.
const LIST_PAGE_TITLE_IDS = Object.freeze(['upload.page.listHeading'])

// What the sheet writes in a part that has no words.
const NO_WORDS = new Set(['', 'n/a', 'na', '-', 'none'])
// What a part the service has no words for says, in place of them.
const NO_SERVICE_WORDS = '(none)'

// An error code, as the backend names them, or a YAML key the sheet names
// a shared page, a file check, a whole page, a form's error, the words
// every page shares, a habitat's Errors panel or its Actions row by, in full,
// such as upload.fileProblem, pages.privateBeta, forms.habitatRef.tooLong or
// actions.enhancementUnitLoss. A code ending "_*" stands for every code it
// begins.
const CODE =
  /\b[A-Z][A-Z0-9]*(?:(?:_[A-Z0-9]+)+(?:_\*)?|_\*)|\b(?:upload|fileCheck|pages|forms|common|habitat|actions)(?:\.[a-zA-Z][a-zA-Z0-9]*)+/g
const WILDCARD = '_*'
const ERROR_CODE = /^[A-Z][A-Z0-9_]+$/

// The words a cell's line begins with when the service shows it only in some
// cases, as rows.mjs writes them: "If {ref} is not known: …".
const CONDITION = /^\s*(?:If |For |Otherwise|With )[^:]*:\s*/
// The words a variant's line begins with, as rows.mjs writes them:
// "bng-service variant: …". The page shows the variant's words alone.
const VARIANT = /^\s*[\w-]+ variant:\s*/
const LINK_TEXT = /\[([^\]]+)\]\([^)]+\)/g
const PLACEHOLDER = /\{[^}]*\}/g
const QUOTES = [
  [/[‘’]/g, "'"],
  [/[“”]/g, '"']
]
const SPACES = /\s+/g
const TRAILING_STOP = /\.$/

// The rows whose body's lines are all shown, not one for each case, so the
// sheet words them as one text: a whole page's paragraphs, and an Actions
// row's description and its link.
const WHOLE_BODY_SHOWN = new Set([SHOWN.PAGE, SHOWN.ACTION])

// The checks of a sheet row the service has no code for.
const SHEET_ONLY = new Set([CHECK.NO_CODE, CHECK.NOT_IN_SERVICE])

const COLUMN_HEADERS = Object.fromEntries(
  COLUMNS.map(({ key, header }) => [key, header])
)

// --- The sheet ---

/** A cell's value as text: rich text and links by their words, a formula by its result. */
function cellText(value) {
  if (value === null || value === undefined) {
    return ''
  }
  if (value instanceof Date) {
    return value.toISOString().slice(0, DATE_LENGTH)
  }
  if (typeof value !== 'object') {
    return String(value)
  }
  if (Array.isArray(value.richText)) {
    return value.richText.map((run) => run.text).join('')
  }
  if ('text' in value) {
    return cellText(value.text)
  }
  if ('result' in value) {
    return cellText(value.result)
  }
  return ''
}

const DATE_LENGTH = 10
const HEADER_ROW = 1

/** The headers a tab must have, by the key each row is read into. */
function requiredHeaders(tab) {
  return {
    problem: PROBLEM_HEADER,
    code: CODE_HEADER,
    ...Object.fromEntries(tab.parts.map((part) => [part.key, part.header]))
  }
}

/** The headers a tab is read by, required or not. */
function tabHeaders(tab) {
  return {
    category: tab.category,
    ...requiredHeaders(tab),
    ...SHEET_OTHER_HEADERS
  }
}

/**
 * One tab's rows, each by its headers' keys and its row number in the tab.
 * Refuses a tab without one of the columns it compares, as a renamed column
 * would otherwise read as no words.
 */
function readTab(workbook, tab) {
  const sheet = workbook.getWorksheet(tab.name)
  if (!sheet) {
    throw new Error(`The content design sheet has no "${tab.name}" tab`)
  }
  const width = sheet.columnCount
  const cells = (row) =>
    Array.from({ length: width }, (_, index) =>
      cellText(row.getCell(index + 1).value).trim()
    )
  const headers = cells(sheet.getRow(HEADER_ROW))
  const missing = Object.values(requiredHeaders(tab)).filter(
    (header) => !headers.includes(header)
  )
  if (missing.length > 0) {
    const names = missing.map((header) => `"${header}"`).join(', ')
    throw new Error(
      `The content design sheet's "${tab.name}" tab has no ${names} column`
    )
  }
  const indexes = Object.entries(tabHeaders(tab)).map(([key, header]) => [
    key,
    headers.indexOf(header)
  ])
  const rows = []
  sheet.eachRow((row, number) => {
    const values = cells(row)
    if (number === HEADER_ROW || values.every((value) => value === '')) {
      return
    }
    rows.push({
      row: String(number),
      ...Object.fromEntries(
        indexes.map(([key, index]) => [key, index < 0 ? '' : values[index]])
      )
    })
  })
  return rows
}

/**
 * The sheet's rows, by tab: each row by its tab's header keys, and its row
 * number in the tab as `row`.
 *
 * @param {Buffer | ArrayBuffer} workbook - the sheet as .xlsx
 * @returns {Promise<Record<string, Array<Record<string, string>>>>}
 */
export async function readSheet(workbook) {
  const book = new ExcelJS.Workbook()
  await book.xlsx.load(workbook)
  return Object.fromEntries(
    SHEET_TABS.map((tab) => [tab.key, readTab(book, tab)])
  )
}

/**
 * The URL a Google Sheet downloads from as .xlsx, every tab, from the URL it
 * is opened at: .../d/<id>/edit?gid=<tab>#gid=<tab>, or .../u/<n>/d/<id>/...
 * when more than one Google account is signed in. Which tab it is opened at
 * does not matter: the tabs are read by name. A URL that is not a Google
 * Sheet's is kept.
 *
 * @param {string} url
 * @returns {string}
 */
export function sheetXlsxUrl(url) {
  const parsed = new URL(url)
  const id = /\/spreadsheets\/(?:u\/\d+\/)?d\/([^/]+)/.exec(
    parsed.pathname
  )?.[1]
  if (!id) {
    return url
  }
  return `${parsed.origin}/spreadsheets/d/${id}/export?format=xlsx`
}

const XLSX_CONTENT = 'spreadsheetml'

/**
 * The sheet as .xlsx. It must be shared with anyone with the link: a sheet
 * that is not sends Google's sign-in page instead.
 *
 * @param {string} url - the sheet's URL, as opened or as a download
 * @param {typeof fetch} [fetchImpl]
 * @returns {Promise<Buffer>}
 */
export async function fetchSheet(url, fetchImpl = fetch) {
  const response = await fetchImpl(sheetXlsxUrl(url), { redirect: 'follow' })
  if (!response.ok) {
    throw new Error(
      `Could not read the content design sheet: HTTP ${response.status}`
    )
  }
  const type = response.headers.get('content-type') ?? ''
  if (!type.includes(XLSX_CONTENT)) {
    throw new Error(
      'Could not read the content design sheet: Google did not send it as .xlsx, so it may no longer be shared with anyone with the link'
    )
  }
  return Buffer.from(await response.arrayBuffer())
}

// --- Comparing ---

/**
 * A text as compared: a link by its text, any {value} alike, quotes straight,
 * spaces single, and no full stop at its end. Capitals and spelling count.
 */
export function normalise(text) {
  let result = String(text ?? '')
    .replaceAll(LINK_TEXT, '$1')
    .replaceAll(PLACEHOLDER, '{}')
  for (const [pattern, replacement] of QUOTES) {
    result = result.replaceAll(pattern, replacement)
  }
  return result.replaceAll(SPACES, ' ').trim().replace(TRAILING_STOP, '')
}

/** A cell's texts, one for each case it is shown in, as compared. */
function alternatives(cell) {
  return String(cell ?? '')
    .split('\n')
    .map((line) => normalise(line.replace(CONDITION, '').replace(VARIANT, '')))
    .filter(Boolean)
}

function hasWords(text) {
  return !NO_WORDS.has(
    String(text ?? '')
      .trim()
      .toLowerCase()
  )
}

/**
 * The error IDs a Code cell names: each code it holds, and for a code
 * ending "_*" every known ID it begins.
 *
 * @param {string} cell
 * @param {string[]} knownIds
 * @returns {string[]}
 */
export function codesIn(cell, knownIds) {
  const found = String(cell ?? '').match(CODE) ?? []
  const ids = found.flatMap((code) => {
    if (!code.endsWith(WILDCARD)) {
      return [code]
    }
    const prefix = code.slice(0, -1)
    const matched = knownIds.filter((id) => id.startsWith(prefix)).sort()
    // One that begins none is still a code the sheet names: the service lacks it.
    return matched.length > 0 ? matched : [code]
  })
  return [...new Set(ids)]
}

// How rows.mjs joins the places an entry is shown, for one shown in several.
const SHOWN_SEPARATOR = '; '

/** Whether a row is an edit made on screen that has words of its own there. */
function isWordedEdit(row) {
  return (
    String(row.shown ?? '')
      .split(SHOWN_SEPARATOR)
      .includes(SHOWN.EDIT) &&
    (hasWords(row.summary) || hasWords(row.inline))
  )
}

/**
 * The tabs of the sheet a service row belongs in: error codes and the
 * drop-out page's shared pages in the service sheet; forms' errors in the
 * form sheet, as is an edit made on screen with words of its own there, so
 * such a code is in both; and every other message (whole pages, the file
 * check, the words every page shares) in the page sheet. The drop-out page's
 * building blocks belong in none.
 *
 * @param {Record<string, string>} row - from buildRows
 * @returns {string[]} the tabs' keys, in the sheet's order
 */
export function tabsFor(row) {
  if (isUploadText(row)) {
    return []
  }
  if (ERROR_CODE.test(row.id) || row.shown === SHOWN.FALLBACK) {
    return isWordedEdit(row) ? ['codes', 'forms'] : ['codes']
  }
  return [row.shown === SHOWN.FORM ? 'forms' : 'pages']
}

/** The service's words a part can match, under each column's header but its first. */
function serviceText(row, part) {
  return part.service
    .filter((key) => hasWords(row[key]))
    .map((key) =>
      key === part.service[0] ? row[key] : `${COLUMN_HEADERS[key]}: ${row[key]}`
    )
    .join('\n')
}

/**
 * The parts of a sheet row whose words the service does not show, with both
 * texts.
 */
function differingParts(sheetRow, row, tab, listPageTitles) {
  return tab.parts
    .filter((part) => hasWords(sheetRow[part.key]))
    .flatMap((part) => {
      const candidates = part.service.flatMap((key) => alternatives(row[key]))
      if (WHOLE_BODY_SHOWN.has(row.shown)) {
        candidates.push(...part.service.map((key) => normalise(row[key])))
      }
      if (part.listPageTitle) {
        candidates.push(...listPageTitles)
      }
      if (candidates.includes(normalise(sheetRow[part.key]))) {
        return []
      }
      return [
        {
          label: part.label,
          sheet: sheetRow[part.key],
          service: serviceText(row, part) || NO_SERVICE_WORDS
        }
      ]
    })
}

/** The sheet's words, a part a line, for a row the service has no code for. */
function sheetWords(sheetRow, tab) {
  return tab.parts
    .filter((part) => hasWords(sheetRow[part.key]))
    .map((part) => ({
      label: part.label,
      sheet: sheetRow[part.key],
      service: ''
    }))
}

function checkOf(row, parts) {
  if (parts.length === 0) {
    return CHECK.MATCHES
  }
  return row.status === STATUS.FINAL ? CHECK.DIFFERS_FROM_FINAL : CHECK.DIFFERS
}

/**
 * The check of a sheet row that gives no words: it matches when each part
 * says it has none, such as "n/a", and the service has none for any part of
 * the tab, as for an edit made on screen in the service sheet. A blank part is
 * wording still to write.
 */
function noWordsCheck(sheetRow, row, tab) {
  const saysNone = tab.parts.every(
    (part) => String(sheetRow[part.key] ?? '').trim() !== ''
  )
  const serviceHasNone = !tab.parts.some((part) =>
    part.service.some((key) => hasWords(row[key]))
  )
  return saysNone && serviceHasNone ? CHECK.MATCHES : CHECK.NO_WORDING
}

/**
 * Compare one sheet row's codes with the export's rows.
 *
 * @returns {Array<object>} a result for each code it names, or one for none
 */
function compareSheetRow(sheetRow, context) {
  const { tab, byId, firstRow, listPageTitles } = context
  const base = {
    tab: tab.key,
    row: sheetRow.row,
    problem: sheetRow.problem,
    sheetWording: Object.fromEntries(
      tab.parts.map((part) => [part.key, sheetRow[part.key] ?? ''])
    ),
    sheetColumns: Object.fromEntries(
      ['category', ...Object.keys(SHEET_OTHER_HEADERS)].map((key) => [
        key,
        sheetRow[key] ?? ''
      ])
    )
  }
  const ids = codesIn(sheetRow.code, [...byId.keys()])
  if (ids.length === 0) {
    return [
      {
        ...base,
        id: sheetRow.code.split('\n')[0],
        check: CHECK.NO_CODE,
        status: '',
        source: '',
        parts: sheetWords(sheetRow, tab)
      }
    ]
  }
  return ids.map((id) => {
    const row = byId.get(id)
    const earlier = firstRow.get(id)
    if (earlier === undefined) {
      firstRow.set(id, sheetRow.row)
    }
    if (!row) {
      return {
        ...base,
        id,
        check: CHECK.NOT_IN_SERVICE,
        status: '',
        source: '',
        parts: sheetWords(sheetRow, tab)
      }
    }
    const found = {
      ...base,
      id,
      status: row.status,
      source: row.source,
      serviceWords: rowWords(row)
    }
    if (earlier !== undefined) {
      return {
        ...found,
        check: CHECK.DUPLICATE,
        duplicateOf: earlier,
        parts: []
      }
    }
    if (!tab.parts.some((part) => hasWords(sheetRow[part.key]))) {
      return { ...found, check: noWordsCheck(sheetRow, row, tab), parts: [] }
    }
    const parts = differingParts(sheetRow, row, tab, listPageTitles)
    return { ...found, check: checkOf(row, parts), parts }
  })
}

/**
 * The sheet compared with the export, tab by tab: a result for each code each
 * of a tab's rows names, in the tab's order, then one for each message that
 * belongs in the tab (see tabsFor) and that it does not have. Each result names
 * its tab. The drop-out page's building blocks, such as upload.unknown.blank,
 * are not errors and have none.
 *
 * @param {Awaited<ReturnType<typeof readSheet>>} sheet
 * @param {Array<Record<string, string>>} rows - from buildRows, every group
 * @returns {Array<{
 *   tab: string, row: string, problem: string, id: string, check: string,
 *   status: string, source: string, duplicateOf?: string,
 *   parts: Array<{ label: string, sheet: string, service: string }>
 * }>}
 */
export function compareWithSheet(sheet, rows) {
  const byId = new Map(rows.map((row) => [row.id, row]))
  const listPageTitles = LIST_PAGE_TITLE_IDS.flatMap((id) =>
    alternatives(byId.get(id)?.body)
  )
  return SHEET_TABS.flatMap((tab) => {
    const context = { tab, byId, firstRow: new Map(), listPageTitles }
    const results = (sheet[tab.key] ?? []).flatMap((sheetRow) =>
      compareSheetRow(sheetRow, context)
    )
    const missing = rows
      .filter(
        (row) => tabsFor(row).includes(tab.key) && !context.firstRow.has(row.id)
      )
      .map((row) => unmatched(row, CHECK.NOT_IN_SHEET, tab.key))
    return [...results, ...missing]
  })
}

/** A row's words, a part a line after its column's header. */
function rowWords(row) {
  return [`Where it is shown: ${row.shown}`]
    .concat(
      WORDING_KEYS.filter((key) => hasWords(row[key])).map(
        (key) => `${COLUMN_HEADERS[key]}: ${row[key]}`
      )
    )
    .join('\n')
}

/** A result for a row no sheet row is compared with, with its own words. */
function unmatched(row, check, tab) {
  return {
    tab,
    row: '',
    problem: '',
    id: row.id,
    check,
    status: row.status,
    source: row.source,
    serviceWords: rowWords(row),
    parts: []
  }
}

/**
 * Every error's row, each with its own words and the tab it belongs in, for
 * when the sheet could not be read: the page still lists every error. The
 * drop-out page's building blocks are left out, as compareWithSheet leaves
 * them out.
 *
 * @param {Array<Record<string, string>>} rows - from buildRows, every group
 * @returns {ReturnType<typeof compareWithSheet>}
 */
export function notCompared(rows) {
  return SHEET_TABS.flatMap((tab) =>
    rows
      .filter((row) => tabsFor(row).includes(tab.key))
      .map((row) => unmatched(row, CHECK.NOT_COMPARED, tab.key))
  )
}

/**
 * How many results have each check, most in need of a fix first, leaving
 * out those none has.
 *
 * @param {Array<{ check: string }>} results
 * @returns {Array<[string, number]>}
 */
export function checkCounts(results) {
  return CHECK_ORDER.map((check) => [
    check,
    results.filter((result) => result.check === check).length
  ]).filter(([, count]) => count > 0)
}

/** A result's check, naming the row a duplicate repeats. */
function checkText(result) {
  return result.duplicateOf
    ? `${result.check} of row ${result.duplicateOf}`
    : result.check
}

function partLines(parts, side) {
  return parts
    .filter((part) => part[side])
    .map((part) => `${part.label}: ${part[side]}`)
    .join('\n')
}

function differs(result) {
  return (
    result.check === CHECK.DIFFERS || result.check === CHECK.DIFFERS_FROM_FINAL
  )
}

/**
 * A result as one record: each differing part's texts a line, after its
 * label.
 *
 * @param {ReturnType<typeof compareWithSheet>[number]} result
 * @returns {Record<string, string>}
 */
export function checkRecord(result) {
  return {
    row: result.row,
    id: result.id,
    check: checkText(result),
    status: result.status,
    problem: result.problem,
    differs: differs(result)
      ? result.parts.map((part) => part.label).join(', ')
      : '',
    sheet: partLines(result.parts, 'sheet'),
    service: differs(result)
      ? partLines(result.parts, 'service')
      : (result.serviceWords ?? ''),
    source: result.source
  }
}

// --- The workbook laid out like the sheet ---

/**
 * The columns of a tab laid out like the content design sheet: the tab's own
 * columns in its order, so its rows can be pasted into it, then its row in
 * the sheet and what the comparison found.
 *
 * @param {(typeof SHEET_TABS)[number]} tab
 * @returns {Array<{ key: string, header: string }>}
 */
export function sheetLayoutColumns(tab) {
  return [
    { key: 'category', header: tab.category },
    { key: 'problem', header: PROBLEM_HEADER },
    { key: 'code', header: CODE_HEADER },
    { key: 'whenChecked', header: SHEET_OTHER_HEADERS.whenChecked },
    ...tab.parts.map(({ key, header }) => ({ key, header })),
    { key: 'candidate', header: SHEET_OTHER_HEADERS.candidate },
    { key: 'jira', header: SHEET_OTHER_HEADERS.jira },
    { key: 'row', header: 'Row in sheet' },
    { key: 'check', header: 'Check' },
    { key: 'differs', header: 'Parts that differ' },
    { key: 'status', header: 'Status in service' },
    { key: 'shown', header: 'Where it is shown' },
    { key: 'source', header: 'Source' }
  ]
}

/**
 * A sheet cell that says it has no words, such as "n/a", kept as it is; blank
 * for any other. A row copied back into the sheet then still says so, rather
 * than reading as wording still to write.
 */
function saysNone(cell) {
  const text = String(cell ?? '').trim()
  return text !== '' && !hasWords(text) ? text : ''
}

/** The first of a row's cells that has words, or blank. */
function firstWords(row, keys) {
  const key = keys.find((name) => hasWords(row?.[name]))
  return key ? row[key] : ''
}

/**
 * Each result as a row laid out like its tab of the content design sheet,
 * holding the service's current wording in full, in the order the page lists
 * them: for the content design team to copy into their working copy of the
 * sheet. A row the service has no code for keeps the sheet's own words.
 *
 * @param {ReturnType<typeof compareWithSheet>} results
 * @param {Array<Record<string, string>>} rows - from buildRows, every group
 * @returns {Array<Record<string, string>>} each with its tab's key as `tab`,
 *   and its check as `checkName`, without the row a duplicate repeats
 */
export function sheetLayoutRecords(results, rows) {
  const byId = new Map(rows.map((row) => [row.id, row]))
  return results.map((result) => {
    const tab = TABS_BY_KEY.get(result.tab)
    const row = SHEET_ONLY.has(result.check) ? undefined : byId.get(result.id)
    const sheetOwn = new Map(
      result.parts.map((part) => [part.label, part.sheet])
    )
    const words = Object.fromEntries(
      tab.parts.map((part) => [
        part.key,
        row
          ? firstWords(row, part.layout ?? part.service) ||
            saysNone(result.sheetWording?.[part.key])
          : (sheetOwn.get(part.label) ?? '')
      ])
    )
    return {
      category: '',
      whenChecked: '',
      candidate: '',
      jira: '',
      ...result.sheetColumns,
      tab: tab.key,
      row: result.row,
      problem: result.problem,
      code: result.id,
      ...words,
      check: checkText(result),
      checkName: result.check,
      differs: checkRecord(result).differs,
      status: result.status,
      shown: row ? [row.shown].flat().join('; ') : '',
      source: result.source
    }
  })
}
