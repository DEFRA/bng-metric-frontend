// The Flags page's table (BMD-1137): one row per habitat with at least one
// orange flag, across both stages and every unit type.

import {
  ORANGE_FLAG_TEXT,
  collectFlaggedHabitats
} from '../common/helpers/orange-flags.js'
import { buildRefCell, textCell } from '../common/helpers/habitat-grid.js'
import {
  REF_COLUMN_ATTRIBUTE,
  SORT_TIES_BY_REF_ATTRIBUTE
} from '../../shared/habitat-details-sort.js'
import {
  RETENTION_CREATED,
  RETENTION_ENHANCED
} from '../post-intervention-habitat-details/retention.js'

const NO_SUPPORTING_INFORMATION = 'No data'
const REF_SORT_LOCALE = 'en'
const WRAP_CELL_CLASS = 'app-habitat-details-table__cell--wrap'
const MULTILINE_CELL_CLASS = `${WRAP_CELL_CLASS} app-habitat-details-table__cell--multiline`
const STAGE_ORDER = ['Baseline', RETENTION_CREATED, RETENTION_ENHANCED]

// The browser sorts ties on these columns by Ref, which is the second column
// here, so the table names it.
const REF_COLUMN = 1
const TIES_BY_REF = { [SORT_TIES_BY_REF_ATTRIBUTE]: true }

function rowRef({ feature }) {
  return feature?.ref?.trim() || feature?.featureId || ''
}

// Ref ascending (AC5), numbers compared as numbers so B-A2 precedes B-A10.
// Rows that share a Ref fall back to stage order, so the render is stable.
function compareRows(left, right) {
  return (
    rowRef(left).localeCompare(rowRef(right), REF_SORT_LOCALE, {
      numeric: true
    }) || STAGE_ORDER.indexOf(left.stage) - STAGE_ORDER.indexOf(right.stage)
  )
}

function supportingInformationCell(comment) {
  const text =
    typeof comment === 'string' && comment.trim() !== ''
      ? comment.trim()
      : NO_SUPPORTING_INFORMATION
  return { text, classes: MULTILINE_CELL_CLASS }
}

function flagsCell(flags) {
  return {
    lines: flags.map((code) => ORANGE_FLAG_TEXT[code]),
    classes: WRAP_CELL_CLASS
  }
}

const COLUMNS = [
  { text: 'Stage', attributes: TIES_BY_REF },
  { text: 'Ref', ariaSort: 'ascending' },
  { text: 'Unit type', attributes: TIES_BY_REF },
  { text: 'Habitat type', attributes: TIES_BY_REF },
  { text: 'Flag', sortable: false },
  { text: 'Supporting information', sortable: false }
]

// The Ref link opens the details page in the same tab (AC9). It carries no
// returnUrl: the baseline details page accepts none, so Back goes to the
// habitat's own list, as from any other link to it.
function buildRow(entry, projectId) {
  const { feature, stage, unitType, flags, detailsRoute } = entry
  return [
    textCell(stage),
    buildRefCell(feature, projectId, detailsRoute),
    textCell(unitType),
    textCell(feature.type),
    flagsCell(flags),
    supportingInformationCell(feature.comment)
  ]
}

/**
 * The table's columns and rows, sorted by Ref; no rows when the project has
 * no orange flags (AC6).
 *
 * @param {object} project the project document
 * @param {string} projectId
 */
function buildFlagsTable(project, projectId) {
  const rows = collectFlaggedHabitats(project)
    .sort(compareRows)
    .map((entry) => buildRow(entry, projectId))

  return {
    columns: COLUMNS,
    habitatRows: rows,
    attributes: {
      [REF_COLUMN_ATTRIBUTE]: REF_COLUMN,
      'data-testid': 'flags-table'
    }
  }
}

export { buildFlagsTable }
