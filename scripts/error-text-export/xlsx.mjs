import ExcelJS from 'exceljs'

import {
  CHECK_COLOURS,
  CHECK_ORDER,
  SHEET_TABS,
  sheetLayoutColumns,
  sheetLayoutRecords
} from './content-design.mjs'
import { COLUMNS, DEFAULT_GROUPS, statusCounts } from './rows.mjs'

// The export as an Excel workbook: a sheet of the rows, filterable, with its
// header row and error IDs frozen in view, and a sheet saying which commit
// the rows were read from and how many have each status.

const SHEET_NAME = 'Error messages'
const ABOUT_SHEET_NAME = 'About'
const HEADER_ROW = 1
const ABOUT_KEY_WIDTH = 14
const ABOUT_VALUE_WIDTH = 80

/**
 * @param {Array<Record<string, string>>} rows - from buildRows
 * @param {{ date: string, branch: string, commit: string, commitUrl: string }} meta
 * @param {typeof COLUMNS} [columns]
 * @returns {Promise<Buffer>}
 */
export async function toXlsx(rows, meta, columns = COLUMNS) {
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'bng-metric-frontend'
  workbook.created = new Date(meta.date)
  workbook.modified = workbook.created

  const sheet = workbook.addWorksheet(SHEET_NAME, {
    views: [{ state: 'frozen', xSplit: 1, ySplit: HEADER_ROW }]
  })
  sheet.columns = columns.map(({ key, header, width }) => ({
    key,
    header,
    width
  }))
  for (const row of rows) {
    sheet.addRow(row)
  }

  sheet.eachRow((row) => {
    row.alignment = { vertical: 'top', wrapText: true }
  })
  sheet.getRow(HEADER_ROW).font = { bold: true }
  sheet.autoFilter = {
    from: { row: HEADER_ROW, column: 1 },
    to: { row: HEADER_ROW, column: columns.length }
  }

  linkSources(sheet)

  const about = workbook.addWorksheet(ABOUT_SHEET_NAME)
  about.columns = [{ width: ABOUT_KEY_WIDTH }, { width: ABOUT_VALUE_WIDTH }]
  about.addRows([
    ['Generated', meta.date],
    ['Branch', meta.branch],
    ['Commit', { text: meta.commit, hyperlink: meta.commitUrl }],
    ['Error IDs', rows.length],
    ...Object.entries(statusCounts(rows)),
    ['Rows', (meta.groups ?? DEFAULT_GROUPS).join(', ')]
  ])

  return Buffer.from(await workbook.xlsx.writeBuffer())
}

/**
 * Make each Source cell a link. A cell holds one link: a row's first source,
 * which is the drop-out page's entry for a code that is in two sections.
 */
function linkSources(sheet) {
  sheet.getColumn('source').eachCell((cell, rowNumber) => {
    if (rowNumber > HEADER_ROW && cell.value) {
      const [first] = String(cell.value).split('\n')
      cell.value = { text: String(cell.value), hyperlink: first }
    }
  })
}

// --- The workbook laid out like the content design sheet ---

const KEY_SHEET_NAME = 'Key'
// Each Confluence status lozenge's colour as a fill, as Confluence draws it.
const LOZENGE_FILLS = Object.freeze({
  Green: 'FFE3FCEF',
  Yellow: 'FFFFF0B3',
  Red: 'FFFFEBE6',
  Grey: 'FFDFE1E6'
})
const LAYOUT_WIDTHS = Object.freeze({
  category: 28,
  problem: 50,
  code: 34,
  whenChecked: 28,
  candidate: 14,
  jira: 16,
  row: 10,
  check: 22,
  differs: 18,
  status: 16,
  shown: 24,
  source: 40
})
const WORDING_WIDTH = 50
const KEY_CHECK_WIDTH = 24
const KEY_COUNT_WIDTH = 10

function fillOf(check) {
  const argb = LOZENGE_FILLS[CHECK_COLOURS[check]]
  return argb
    ? { type: 'pattern', pattern: 'solid', fgColor: { argb } }
    : undefined
}

/** One tab, laid out like the sheet's, each row filled in its check's colour. */
function addLayoutTab(workbook, tab, records) {
  const sheet = workbook.addWorksheet(tab.name, {
    views: [{ state: 'frozen', ySplit: HEADER_ROW }]
  })
  const columns = sheetLayoutColumns(tab)
  sheet.columns = columns.map(({ key, header }) => ({
    key,
    header,
    width: LAYOUT_WIDTHS[key] ?? WORDING_WIDTH
  }))
  for (const record of records) {
    const row = sheet.addRow(record)
    const fill = fillOf(record.checkName)
    if (fill) {
      for (let column = 1; column <= columns.length; column++) {
        row.getCell(column).fill = fill
      }
    }
  }
  sheet.eachRow((row) => {
    row.alignment = { vertical: 'top', wrapText: true }
  })
  sheet.getRow(HEADER_ROW).font = { bold: true }
  // Over every row, so a filter applies to them all wherever it is opened.
  sheet.autoFilter = {
    from: { row: HEADER_ROW, column: 1 },
    to: { row: Math.max(HEADER_ROW, sheet.rowCount), column: columns.length }
  }
  linkSources(sheet)
}

/** The Key tab: each check, in its colour, with its count, then where it came from. */
function addKeyTab(workbook, records, meta) {
  const key = workbook.addWorksheet(KEY_SHEET_NAME)
  key.columns = [
    { width: KEY_CHECK_WIDTH },
    { width: KEY_COUNT_WIDTH },
    { width: ABOUT_VALUE_WIDTH }
  ]
  key.addRow(['Check', 'Rows', 'Tabs']).font = { bold: true }
  for (const check of CHECK_ORDER) {
    const own = records.filter((record) => record.checkName === check)
    if (own.length === 0) {
      continue
    }
    const tabs = SHEET_TABS.filter((tab) =>
      own.some((record) => record.tab === tab.key)
    ).map((tab) => tab.name)
    const row = key.addRow([check, own.length, tabs.join(', ')])
    row.getCell(1).fill = fillOf(check)
  }
  key.addRow([])
  key.addRow(['Generated', meta.date])
  key.addRow(['Branch', meta.branch])
  key.addRow(['Commit', { text: meta.commit, hyperlink: meta.commitUrl }])
}

/**
 * The content design check as a workbook laid out like the content design
 * sheet: a tab for each of its tabs, in its own columns and holding the
 * service's current wording, then the check. Each row is filled in its
 * check's Confluence colour, and the Check column filters by the same label.
 * A Key tab says what each colour is and how many rows have it.
 *
 * @param {ReturnType<import('./content-design.mjs').compareWithSheet>} results
 * @param {Array<Record<string, string>>} rows - from buildRows, every group
 * @param {{ date: string, branch: string, commit: string, commitUrl: string }} meta
 * @returns {Promise<Buffer>}
 */
export async function toSheetLayoutXlsx(results, rows, meta) {
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'bng-metric-frontend'
  workbook.created = new Date(meta.date)
  workbook.modified = workbook.created
  const records = sheetLayoutRecords(results, rows).map((record, index) => ({
    ...record,
    checkName: results[index].check
  }))
  for (const tab of SHEET_TABS) {
    addLayoutTab(
      workbook,
      tab,
      records.filter((record) => record.tab === tab.key)
    )
  }
  addKeyTab(workbook, records, meta)
  return Buffer.from(await workbook.xlsx.writeBuffer())
}
