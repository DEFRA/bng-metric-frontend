// Showing and hiding the columns of a habitat data table (BMD-1253).
//
// The user's choices are kept in the session, for each table of each project,
// so they last until the user signs out or the session times out: both reset
// the session. Only the hidden columns are saved, by their keys, so a column
// added to a table later is shown, and a heading can be reworded.
import Joi from 'joi'

import { hasFlash } from './has-flash.js'

const HIDDEN_COLUMNS_SESSION_KEY = 'hiddenTableColumns'

// A one-off session message naming the table whose choices were just changed,
// so its filter panel is open on the next page only, showing the result.
const OPEN_FILTER_FLASH_KEY = 'openColumnFilter'

// Ref is every table's first column, and is always shown.
const REF_COLUMN_COUNT = 1

const MAX_COLUMN_NAME_LENGTH = 100
const MAX_COLUMNS = 50
const columnName = Joi.string().max(MAX_COLUMN_NAME_LENGTH)

/**
 * The filter panel's form: `apply` with the ticked columns, `show` with a
 * hidden column to show again, or `clear` to show them all.
 */
const columnChoicePayload = Joi.object({
  crumb: Joi.string(),
  table: Joi.string().max(MAX_COLUMN_NAME_LENGTH).required(),
  columns: Joi.array().items(columnName).max(MAX_COLUMNS).single().default([]),
  apply: Joi.string(),
  show: columnName,
  clear: Joi.string()
}).xor('apply', 'show', 'clear')

/** The columns a user can hide: all but Ref. */
function optionalColumns(grid) {
  return grid.columns.slice(REF_COLUMN_COUNT)
}

function hiddenColumnsIn(request, projectId, tableId) {
  return (
    request.yar?.get(HIDDEN_COLUMNS_SESSION_KEY)?.[projectId]?.[tableId] ?? []
  )
}

function saveHiddenColumns(request, projectId, tableId, hidden) {
  const saved = request.yar.get(HIDDEN_COLUMNS_SESSION_KEY) ?? {}
  request.yar.set(HIDDEN_COLUMNS_SESSION_KEY, {
    ...saved,
    [projectId]: { ...saved[projectId], [tableId]: hidden }
  })
}

/**
 * The columns hidden once the submitted choice is made.
 *
 * @param {{ columns: string[], show?: string, clear?: string }} payload
 * @param {{ key: string }[]} optional the columns the table can hide
 * @param {string[]} hidden the keys of the columns hidden now
 * @returns {string[]}
 */
function hiddenAfter(payload, optional, hidden) {
  if (payload.clear) {
    return []
  }
  if (payload.show) {
    return hidden.filter((key) => key !== payload.show)
  }
  return optional
    .map(({ key }) => key)
    .filter((key) => !payload.columns.includes(key))
}

/**
 * Save the choice submitted for a table, and leave its panel open on the page
 * it returns to.
 *
 * @param {import('@hapi/hapi').Request} request
 * @param {object} table
 * @param {string} table.projectId
 * @param {string} table.tableId
 * @param {{ columns: { key: string }[] }} table.grid the table with every column
 */
function saveColumnChoice(request, { projectId, tableId, grid }) {
  saveHiddenColumns(
    request,
    projectId,
    tableId,
    hiddenAfter(
      request.payload,
      optionalColumns(grid),
      hiddenColumnsIn(request, projectId, tableId)
    )
  )
  // Replaces any message not yet taken. yar saves a replacement as given, so
  // it has to be a list, as a message it adds would be.
  request.yar.flash(OPEN_FILTER_FLASH_KEY, [tableId], true)
}

/**
 * The user's choices for a project's tables, as a page needs them. Reading
 * them takes the message that opens a panel, so the panel opens once.
 *
 * @param {import('@hapi/hapi').Request} request
 * @param {string} projectId
 * @returns {{ openTable: string | null, hiddenIn: (tableId: string) => string[] }}
 */
function takeColumnChoices(request, projectId) {
  const openTable = hasFlash(request, OPEN_FILTER_FLASH_KEY)
    ? request.yar.flash(OPEN_FILTER_FLASH_KEY)[0]
    : null
  return {
    openTable,
    hiddenIn: (tableId) => hiddenColumnsIn(request, projectId, tableId)
  }
}

/** The choices of a user who has made none: every column, panel closed. */
const NO_COLUMN_CHOICES = Object.freeze({
  openTable: null,
  hiddenIn: () => []
})

/**
 * Leave the hidden columns out of a built grid, and describe its filter panel.
 *
 * @param {{ columns: object[], habitatRows: object[][], totalsRow: object[] }} grid
 * @param {object} options
 * @param {string} options.tableId
 * @param {string} options.action the page the panel's forms post to
 * @param {ReturnType<typeof takeColumnChoices>} options.choices
 */
function withColumnChoices(grid, { tableId, action, choices }) {
  const saved = choices.hiddenIn(tableId)
  const optional = optionalColumns(grid)
  const isHidden = ({ key }) => saved.includes(key)
  const isShownAt = (index) =>
    index < REF_COLUMN_COUNT || !isHidden(grid.columns[index])
  const shownCells = (cells) => cells.filter((_cell, index) => isShownAt(index))

  return {
    columns: shownCells(grid.columns),
    habitatRows: grid.habitatRows.map((row) => shownCells(row)),
    totalsRow: shownCells(grid.totalsRow),
    columnFilter: {
      tableId,
      action,
      open: choices.openTable === tableId,
      hidden: optional
        .filter(isHidden)
        .map(({ key, text }) => ({ value: key, text })),
      items: optional.map((column) => ({
        value: column.key,
        text: column.text,
        checked: !isHidden(column)
      }))
    }
  }
}

export {
  HIDDEN_COLUMNS_SESSION_KEY,
  NO_COLUMN_CHOICES,
  columnChoicePayload,
  saveColumnChoice,
  takeColumnChoices,
  withColumnChoices
}
