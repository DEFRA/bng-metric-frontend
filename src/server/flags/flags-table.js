// The Flags page's table (BMD-1137): one row per habitat with at least one
// orange flag, across both stages and every unit type.

import {
  ORANGE_FLAG_TEXT,
  collectFlaggedHabitats
} from '../common/helpers/orange-flags.js'
import {
  buildRefCell,
  compareFeatureRefs,
  textCell
} from '../common/helpers/habitat-grid.js'
import { sourceValue } from '../common/helpers/post-intervention-habitat-grid.js'
import { supportingInformationDisplay } from '../common/helpers/supporting-information.js'
import {
  REF_COLUMN_ATTRIBUTE,
  SORT_TIES_BY_REF_ATTRIBUTE
} from '../../shared/habitat-details-sort.js'
import {
  RETENTION_CREATED,
  RETENTION_ENHANCED
} from '../post-intervention-habitat-details/retention.js'
import { HABITAT_UPLOAD_TYPES } from '../common/helpers/habitat-upload-types.js'
import {
  FLAGS_PATH,
  projectPageHref
} from '../common/helpers/unit-type-navigation.js'

const WRAP_CELL_CLASS = 'app-habitat-details-table__cell--wrap'
const MULTILINE_CELL_CLASS = `${WRAP_CELL_CLASS} app-habitat-details-table__cell--multiline`
const BASELINE_STAGE = 'Baseline'
const STAGE_ORDER = [BASELINE_STAGE, RETENTION_CREATED, RETENTION_ENHANCED]

// The browser sorts ties on these columns by Ref, which is the second column
// here, so the table names it.
const REF_COLUMN = 1
const TIES_BY_REF = { [SORT_TIES_BY_REF_ATTRIBUTE]: true }

// Ref ascending (AC5), in the same order as the habitat grids. Rows that
// share a Ref fall back to stage order, so the render is stable.
function compareRows(left, right) {
  return (
    compareFeatureRefs(left.feature, right.feature) ||
    STAGE_ORDER.indexOf(left.stage) - STAGE_ORDER.indexOf(right.stage)
  )
}

function supportingInformationCell(comment) {
  return {
    text: supportingInformationDisplay(comment),
    classes: MULTILINE_CELL_CLASS
  }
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

// A Created or Enhanced habitat keeps its type under `proposed`, as the
// post-intervention grids read it; an older document has it at the root.
function habitatType(feature, stage) {
  if (stage === BASELINE_STAGE) {
    return feature.type
  }
  return sourceValue(feature, feature.proposed, 'type')
}

// The Ref link opens the details page in the same tab (AC9). A baseline
// habitat's link names this page in returnUrl, so its Back and Cancel come
// back here. A post-intervention habitat's goes back to its own list.
function buildRow(entry, projectId) {
  const { feature, stage, unitType, flags, detailsRoute } = entry
  const returnUrl =
    detailsRoute === HABITAT_UPLOAD_TYPES.baseline.detailsRoute
      ? projectPageHref(projectId, FLAGS_PATH)
      : undefined
  return [
    textCell(stage),
    buildRefCell(feature, projectId, detailsRoute, returnUrl),
    textCell(unitType),
    textCell(habitatType(feature, stage)),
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
